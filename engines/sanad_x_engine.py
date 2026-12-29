import json
import math
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
RULES_PATH = BASE_DIR / "ontology" / "oman_rules_matrix.json"
MASTER_DB_PATH = BASE_DIR / "data" / "sanad_master_db.json"
OUTPUT_PATH = BASE_DIR / "data" / "verified_graph.json"

DOC_NAMES_AR = {
    "CR": "السجل التجاري",
    "TENANCY_CONTRACT": "عقد الإيجار البلدي",
    "MUNICIPAL_LICENSE": "الترخيص البلدي",
    "CHAMBER_CERT": "شهادة الانتساب (غرفة عُمان)",
    "IBAN_CERT": "شهادة الحساب البنكي (IBAN)",
    "SPONSOR_ID": "البطاقة المدنية للكفيل",
    "SALARY_CERT": "شهادة الراتب / إثبات الدخل",
    "WORKER_PASSPORT": "جواز سفر العامل",
    "VISITOR_PASSPORT": "جواز سفر الزائر",
    "NOC_RELEASE": "رسالة عدم ممانعة (نقل كفالة)",
    "KINSHIP_PROOF": "إثبات صلة القرابة (عقد زواج/ميلاد)"
}

def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)

def evaluate_company(company: dict, rules: dict) -> dict:
    today = datetime.now().date()
    doc_status = {}
    alerts = []
    risk_score = 0

    for doc in company["documents"]:
        dtype = doc["doc_type"]
        dname = DOC_NAMES_AR.get(dtype, dtype)
        exp_date = datetime.strptime(doc["expiry_date"], "%Y-%m-%d").date()
        days_left = (exp_date - today).days
        is_valid = days_left > 0
        doc_status[dtype] = {"doc_name_ar": dname, "days_left": days_left, "is_valid": is_valid}
        if not is_valid:
            risk_score += 50
            alerts.append(f"⛔ وثيقة منتهية: {dname} منذ {abs(days_left)} يوماً.")
        elif days_left <= rules["warning_threshold_days"]:
            risk_score += 20
            alerts.append(f"⚠️ تنبيه استباقي: {dname} ينتهي خلال {days_left} يوماً.")

    wf = company["workforce"]
    total_staff = wf["omani_count"] + wf["expat_count"]
    actual_oman = (wf["omani_count"] / total_staff) if total_staff > 0 else 1.0
    req_oman = rules["omanization_quotas"].get(company["sector"], 0.15)
    oman_ok = actual_oman >= req_oman

    if company.get("is_foreign_investment") and "cr_reg_date" in company:
        reg_date = datetime.strptime(company["cr_reg_date"], "%Y-%m-%d").date()
        days_since_reg = (today - reg_date).days
        days_to_deadline = 365 - days_since_reg
        if wf["omani_count"] == 0:
            if days_to_deadline <= 0:
                risk_score += 60
                oman_ok = False
                alerts.append("🚨 مخالفة التزام الاستثمار الأجنبي: تجاوزت المنشأة سنة بدون توظيف عماني!")
            elif days_to_deadline <= 45:
                risk_score += 35
                alerts.append(f"⏳ عدّاد الاستثمار الأجنبي: متبقي {days_to_deadline} يوماً لتوظيف مواطن عماني قبل إيقاف السجل.")

    if not oman_ok:
        risk_score += 30
        alerts.append(f"📉 عجز نسبة التعمين: الحالية {actual_oman:.1%} والمطلوبة {req_oman:.1%}.")
    if not wf["wps_compliant"]:
        risk_score += 40
        alerts.append("🚨 إيقاف حماية الأجور (WPS): تأخر تحويل الرواتب يعطل معاملات وزارة العمل.")

    services_report, missing_list = [], []
    gov_total, sanad_total = 0.0, 0.0

    for code in company["requested_services"]:
        rule = rules["corporate_services"][code]
        blockers = []
        for req_doc in rule["required_valid_docs"]:
            dname = DOC_NAMES_AR.get(req_doc, req_doc)
            if req_doc not in doc_status or not doc_status[req_doc]["is_valid"]:
                msg = f"توفير/تجديد ({dname})"
                blockers.append(msg)
                if msg not in missing_list:
                    missing_list.append(msg)
        if rule["requires_omanization"] and not oman_ok:
            blockers.append("استيفاء شرط التعمين")
        if rule["requires_wps"] and not wf["wps_compliant"]:
            blockers.append("تسوية التزام WPS")

        gov_total += rule["gov_fee_omr"]
        sanad_total += rule["sanad_fee_omr"]
        services_report.append({
            "service_name_ar": rule["name_ar"],
            "authority": rule["authority"],
            "status": "READY" if not blockers else "BLOCKED",
            "blockers": blockers,
            "gov_fee_omr": rule["gov_fee_omr"],
            "sanad_fee_omr": rule["sanad_fee_omr"]
        })

    vat = round(sanad_total * rules["vat_rate"], 3)
    grand_total = round(gov_total + sanad_total + vat, 3)

    return {
        "track": "CORPORATE",
        "id": company["company_id"],
        "ref_number": company["cr_number"],
        "title_ar": company["company_name_ar"],
        "subtitle_ar": f"سجل تجاري: {company['cr_number']} | {total_staff} عمال ({wf['omani_count']} عماني)",
        "client_phone": company.get("client_phone", ""),
        "priority": "CRITICAL" if risk_score >= 40 else ("WARNING" if risk_score > 0 else "HEALTHY"),
        "risk_score": risk_score,
        "alerts": alerts,
        "missing_checklist": missing_list,
        "services": services_report,
        "quote": {"gov": round(gov_total, 3), "sanad": round(sanad_total, 3), "vat": vat, "fine": 0.0, "total": grand_total}
    }

def evaluate_individual(ind: dict, rules: dict) -> dict:
    today = datetime.now().date()
    doc_status = {}
    alerts = []
    risk_score = 0
    fine_omr = 0.0

    for doc in ind["documents"]:
        dtype = doc["doc_type"]
        dname = DOC_NAMES_AR.get(dtype, dtype)
        exp_date = datetime.strptime(doc["expiry_date"], "%Y-%m-%d").date()
        days_left = (exp_date - today).days
        is_valid = days_left > 0
        doc_status[dtype] = {"doc_name_ar": dname, "days_left": days_left, "is_valid": is_valid}
        if not is_valid:
            risk_score += 50
            alerts.append(f"⛔ وثيقة منتهية: {dname} منذ {abs(days_left)} يوماً.")
        elif "PASSPORT" in dtype and days_left < rules["min_passport_days"]:
            risk_score += 35
            alerts.append(f"⚠️ قاعدة الـ 6 أشهر: {dname} صالح لـ {days_left} يوماً فقط (يشترط 180 يوماً).")

    if "resident_card_expiry" in ind:
        rc_exp = datetime.strptime(ind["resident_card_expiry"], "%Y-%m-%d").date()
        rc_days = (rc_exp - today).days
        if rc_days < 0:
            months_late = math.ceil(abs(rc_days) / 30)
            fine_omr = float(months_late * 10)
            risk_score += 45
            alerts.append(f"💸 غرامة تأخير بطاقة مقيم: منتهية منذ {abs(rc_days)} يوماً (غرامة مقدرة: {fine_omr:.3f} ر.ع).")

    if not ind.get("medical_passed", True):
        risk_score += 25
        alerts.append("🏥 الفحص الطبي: بانتظار اعتماد نتيجة الفحص الطبي من وزارة الصحة لإصدار الإقامة.")

    services_report, missing_list = [], []
    gov_total, sanad_total = 0.0, 0.0

    for code in ind["requested_services"]:
        rule = rules["individual_services"][code]
        blockers = []
        for req_doc in rule["required_valid_docs"]:
            dname = DOC_NAMES_AR.get(req_doc, req_doc)
            if req_doc not in doc_status or not doc_status[req_doc]["is_valid"]:
                msg = f"توفير/تجديد ({dname})"
                blockers.append(msg)
                if msg not in missing_list:
                    missing_list.append(msg)
            elif rule.get("requires_valid_passport_180d") and "PASSPORT" in req_doc:
                if doc_status[req_doc]["days_left"] < rules["min_passport_days"]:
                    blockers.append(f"تجديد {dname} (أقل من 6 أشهر)")

        if rule.get("requires_medical") and not ind.get("medical_passed", True):
            blockers.append("إتمام الفحص الطبي (وزارة الصحة)")

        gov_total += rule["gov_fee_omr"]
        sanad_total += rule["sanad_fee_omr"]
        services_report.append({
            "service_name_ar": rule["name_ar"],
            "authority": rule["authority"],
            "status": "READY" if not blockers else "BLOCKED",
            "blockers": blockers,
            "gov_fee_omr": rule["gov_fee_omr"],
            "sanad_fee_omr": rule["sanad_fee_omr"]
        })

    vat = round(sanad_total * rules["vat_rate"], 3)
    grand_total = round(gov_total + sanad_total + vat + fine_omr, 3)

    return {
        "track": "INDIVIDUAL",
        "id": ind["sponsor_id"],
        "ref_number": ind["civil_id"],
        "title_ar": f"{ind['sponsor_name_ar']} ({ind['worker_name']})",
        "subtitle_ar": f"الرقم المدني للكفيل: {ind['civil_id']} | الفحص الطبي: {'✅ معتمد' if ind.get('medical_passed') else '⏳ غير مكتمل'}",
        "client_phone": ind.get("client_phone", ""),
        "priority": "CRITICAL" if risk_score >= 40 else ("WARNING" if risk_score > 0 else "HEALTHY"),
        "risk_score": risk_score,
        "alerts": alerts,
        "missing_checklist": missing_list,
        "services": services_report,
        "quote": {"gov": round(gov_total, 3), "sanad": round(sanad_total, 3), "vat": vat, "fine": round(fine_omr, 3), "total": grand_total}
    }

def main():
    rules = load_json(RULES_PATH)
    db = load_json(MASTER_DB_PATH)
    corp_eval = [evaluate_company(c, rules) for c in db.get("companies", [])]
    ind_eval = [evaluate_individual(i, rules) for i in db.get("individuals", [])]

    all_records = corp_eval + ind_eval
    all_records.sort(key=lambda x: x["risk_score"], reverse=True)

    output = {
        "system": "Sanad Service Automation X v2.5 (Dual-Track)",
        "generated_at": datetime.now().isoformat(),
        "records": all_records
    }
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    print(f"✅ [Sanad X v2.5] تم تدقيق {len(corp_eval)} منشأة و {len(ind_eval)} ملف فردي بنجاح!")

if __name__ == "__main__":
    main()
