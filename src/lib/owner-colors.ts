/** Xarajat egasi ranglari: Dilshodbek — qora, Muhammadqodir — qizil, Umumiy — ko'k */
export type OwnerColor = { hex: string; chip: string; soft: string; bar: string; border: string; dot: string };

const DARK: OwnerColor = { hex: "#0f172a", chip: "bg-slate-900 text-white", soft: "bg-slate-900 text-white", bar: "bg-slate-900", border: "border-l-slate-900", dot: "bg-slate-900" };
const RED: OwnerColor = { hex: "#dc2626", chip: "bg-red-600 text-white", soft: "bg-red-50 text-red-700", bar: "bg-red-600", border: "border-l-red-600", dot: "bg-red-600" };
const BLUE: OwnerColor = { hex: "#2563eb", chip: "bg-blue-600 text-white", soft: "bg-blue-50 text-blue-700", bar: "bg-blue-600", border: "border-l-blue-600", dot: "bg-blue-600" };
const OTHER: OwnerColor = { hex: "#64748b", chip: "bg-slate-500 text-white", soft: "bg-slate-100 text-slate-700", bar: "bg-slate-400", border: "border-l-slate-400", dot: "bg-slate-400" };

export function ownerColor(name: string | null | undefined): OwnerColor {
  const n = (name ?? "").toLowerCase();
  if (n.startsWith("dilshod")) return DARK;
  if (n.startsWith("muhammad")) return RED;
  if (n.startsWith("umumiy")) return BLUE;
  return OTHER;
}
