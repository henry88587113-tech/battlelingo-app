import { ROOM_CATEGORIES } from "@/lib/communityHub";

const SELECT =
  "rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11.5px] text-slate-300 outline-none focus:border-cyan-400/40";

export default function CommunityFilters({
  category,
  onCategoryChange,
  language,
  onLanguageChange,
  country,
  onCountryChange,
  visibility,
  onVisibilityChange,
  countryOptions = [],
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {ROOM_CATEGORIES.map((item) => {
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onCategoryChange(item.id)}
              className={`rounded-full border px-3.5 py-1.5 text-[11.5px] transition ${
                active
                  ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
              }`}
            >
              {item.ko}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select value={language} onChange={(event) => onLanguageChange(event.target.value)} className={SELECT}>
          <option value="all">전체 언어</option>
          <option value="ko">한국어</option>
          <option value="en">영어</option>
        </select>

        <select value={country} onChange={(event) => onCountryChange(event.target.value)} className={SELECT}>
          <option value="all">전체 나라</option>
          {countryOptions.map((item) => (
            <option key={item.code} value={item.code}>
              {item.ko}
            </option>
          ))}
        </select>

        <select value={visibility} onChange={(event) => onVisibilityChange(event.target.value)} className={SELECT}>
          <option value="all">전체 공개 여부</option>
          <option value="PUBLIC">공개</option>
          <option value="PRIVATE">비공개</option>
        </select>
      </div>
    </div>
  );
}