import { Globe2, Search, Swords } from "lucide-react";

export default function CommunityHero({ search, onSearchChange, onCreateChat, onCreateGame, roomCount = 0 }) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-card">
      <div className="pointer-events-none absolute inset-0 arena-grid opacity-60" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(760px 320px at 12% 0%, rgba(34,211,238,0.20), transparent 62%), radial-gradient(620px 300px at 88% 10%, rgba(217,70,239,0.20), transparent 62%)",
        }}
      />

      <div className="relative p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 font-display text-[9px] uppercase tracking-[0.22em] text-cyan-200">
              <Globe2 className="h-3 w-3" /> BATTLELINGO
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold leading-tight text-white sm:text-4xl">
              BATTLELINGO
              <span className="mt-1 block bg-gradient-to-r from-cyan-300 via-sky-400 to-fuchsia-400 bg-clip-text text-transparent">
                GLOBAL COMMUNITY
              </span>
            </h1>
            <p className="mt-2.5 max-w-xl text-xs leading-relaxed text-slate-400 sm:text-sm">
              전 세계 플레이어와 언어로 만나고, 친구가 되고, 함께 성장하세요.
            </p>
            <p className="mt-2 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              공개 커뮤니티 방 {roomCount}개
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onCreateChat}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 px-4 py-2.5 font-display text-xs font-semibold text-white transition hover:from-rose-400 hover:to-red-500"
            >
              + 채팅방 만들기
            </button>
            <button
              type="button"
              onClick={onCreateGame}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-400/10 px-4 py-2.5 font-display text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
            >
              <Swords className="h-3.5 w-3.5" /> 게임방 만들기
            </button>
          </div>
        </div>

        <div className="relative mt-5">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            maxLength={60}
            placeholder="방 이름이나 키워드를 검색하세요..."
            className="w-full rounded-xl border border-white/10 bg-black/30 py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/40 focus:outline-none"
          />
        </div>
      </div>
    </section>
  );
}