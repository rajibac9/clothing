import { Select } from "./Field";

// Where shops here buy from and send to come first; the rest follow by name.
const NEAR = ["NP", "IN", "CN", "BD", "TH", "TR", "AE"];
const REST = "AF AU AT BE BT BR CA KH CZ DK EG FI FR DE GR HK HU ID IE IL IT JP KE KR KW LA MY MV MX MA MM NL NZ NO OM PK PH PL PT QA RO RU SA SG ZA ES LK SE CH TW UA GB US VN".split(" ");

const names = new Intl.DisplayNames(["en"], { type: "region" });
const option = (code: string) => ({ value: code, label: names.of(code) ?? code });
const OPTIONS = [...NEAR.map(option), ...REST.map(option).sort((a, b) => a.label.localeCompare(b.label))];

/** The server keeps a country as two letters; people choose it by name. */
export function CountrySelect({ value, onChange }: { value: string | undefined; onChange: (code: string) => void }) {
  const known = !value || OPTIONS.some((o) => o.value === value);
  return <Select label="Country" placeholder="Choose a country" options={known ? OPTIONS : [...OPTIONS, { value, label: value }]} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
}
