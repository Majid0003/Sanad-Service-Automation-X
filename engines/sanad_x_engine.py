import json
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
RULES_PATH = BASE_DIR / "ontology" / "oman_rules_matrix.json"
SAMPLE_PATH = BASE_DIR / "data" / "sample_company.json"
OUTPUT_PATH = BASE_DIR / "data" / "verified_graph.json"

def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)

def evaluate_company(company: dict, rules: dict) -> dict:
    today = datetime.now().date()
    doc_status = {}
    alerts = []

    for doc in company["documents"]:
        exp_date = datetime.strptime(doc["expiry_date"], "%Y-%m-%d").date()
        days_left = (exp_date - today).days
        is_valid = days_left > 0
        doc_status[doc["doc_type"]] = {
            "doc_number": doc["doc_number"],
            "expiry_date": doc["expiry_date"],
            "days_left": days_left,
            "is_valid": is_valid
        }
        if not is_valid:
            alerts.append(f"⛔ وثيقة منتهية: {doc['doc_type']} منذ {abs(days_left)} يوماً.")
        elif days_left <= rules["warning_threshold_days"]:
            alerts.append(f"⚠️ تنبيه استباقي: {doc['doc_type']} تنتهي خلال {days_left} يوماً.")

    wf = company["workforce"]
    total_staff = wf["omani_count"] + wf["expat_count"]
    actual_omanization = (wf["omani_count"] / total_staff) if total_staff > 0 else 1.0
    required_omanization = rules["omanization_quotas"].get(company["sector"], 0.15)
    omanization_ok = actual_omanization >= required_omanization

    if not omanization_ok:
        alerts.append(f"📉 عجز في نسبة التعمين: الحالية {actual_omanization:.1%} والمطلوبة {required_omanization:.1%}.")
    if not wf["wps_compliant"]:
        alerts.append("🚨 تنبيه حماية الأجور (WPS): يوجد تأخير في تحويل الرواتب قد يوقف معاملات وزارة العمل.")

    services_report = []
    client_missing_checklist = []
    total_gov_fees = 0.0
    total_sanad_fees = 0.0

    for srv_code in company["requested_services"]:
        srv_rule = rules["service_catalog"][srv_code]
        blockers = []

        for req_doc in srv_rule["required_valid_docs"]:
            if req_doc not in doc_status or not doc_status[req_doc]["is_valid"]:
                msg = f"مطلوب توفير أو تجديد ({req_doc}) أولاً"
                blockers.append(msg)
                if msg not in client_missing_checklist:
                    client_missing_checklist.append(msg)

        if srv_rule["requires_omanization"] and not omanization_ok:
            blockers.append("تحقيق نسبة التعمين المقررة للقطاع")
        if srv_rule["requires_wps"] and not wf["wps_compliant"]:
            blockers.append("تسوية التزام نظام حماية الأجور (WPS)")

        status = "READY" if not blockers else "BLOCKED"
        gov_fee = srv_rule["gov_fee_omr"]
        sanad_fee = srv_rule["sanad_fee_omr"]
        total_gov_fees += gov_fee
        total_sanad_fees += sanad_fee

        services_report.append({
            "service_code": srv_code,
            "service_name_ar": srv_rule["name_ar"],
            "status": status,
            "blockers": blockers,
            "gov_fee_omr": gov_fee,
            "sanad_fee_omr": sanad_fee
        })

    vat_amount = round(total_sanad_fees * rules["vat_rate"], 3)
    grand_total = round(total_gov_fees + total_sanad_fees + vat_amount, 3)

    return {
        "system": "Sanad Service Automation X",
        "generated_at": datetime.now().isoformat(),
        "company_profile": {
            "company_id": company["company_id"],
            "cr_number": company["cr_number"],
            "company_name_ar": company["company_name_ar"],
            "sector": company["sector"]
        },
        "workforce_metrics": {
            "total_staff": total_staff,
            "omani_count": wf["omani_count"],
            "expat_count": wf["expat_count"],
            "actual_omanization_pct": round(actual_omanization * 100, 1),
            "required_omanization_pct": round(required_omanization * 100, 1),
            "omanization_compliant": omanization_ok,
            "wps_compliant": wf["wps_compliant"]
        },
        "documents_health": doc_status,
        "proactive_alerts": alerts,
        "client_missing_checklist": client_missing_checklist,
        "services_evaluation": services_report,
        "financial_quote_omr": {
            "government_fees": round(total_gov_fees, 3),
            "sanad_service_fees": round(total_sanad_fees, 3),
            "vat_5_pct": vat_amount,
            "grand_total_omr": grand_total
        }
    }

def main():
    rules = load_json(RULES_PATH)
    company = load_json(SAMPLE_PATH)
    result = evaluate_company(company, rules)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print("✅ [Sanad Service Automation X] تم تحديث الخريطة الأنطولوجية وتدقيق الامتثال بنجاح!")

if __name__ == "__main__":
    main()
