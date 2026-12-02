/** TC kimlik no algoritma kontrolü */
export function tcGecerli(tc: string) {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const r = tc.split("").map(Number);
  const tek = r[0] + r[2] + r[4] + r[6] + r[8];
  const cift = r[1] + r[3] + r[5] + r[7];
  if ((((tek * 7 - cift) % 10) + 10) % 10 !== r[9]) return false;
  return r.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === r[10];
}

