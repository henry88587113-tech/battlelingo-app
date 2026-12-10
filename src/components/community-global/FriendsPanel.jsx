import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, Users } from "lucide-react";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { useAuth } from "@/lib/AuthContext";
import {
  cancelFriendRequest,
  getFriendOverview,
  removeFriend,
  respondFriendRequest,
  searchMembers,
  sendFriendRequest,
} from "@/lib/server-fns";

const TABS = [
  { id: "friends", label: "친구" },
  { id: "incoming", label: "받은 요청" },
  { id: "outgoing", label: "보낸 요청" },
  { id: "search", label: "찾기" },
];

const EMPTY = { friends: [], incoming: [], outgoing: [] };

function Person({ person, children }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
      {person.photo ? (
        <img src={person.photo} alt="" className="h-7 w-7 rounded-full object-cover" />
      ) : (
        <span className="grid h-7 w-7 place-items-center rounded-full bg-white/10 font-display text-[10px] text-slate-300">
          {(person.nickname || person.name || "?").slice(0, 1)}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-[11.5px] font-medium text-white">
          <CountryFlag code={person.country} className="h-3 w-4 shrink-0" />
          {person.nickname || person.name || person.email_masked}
        </p>
        <p className="truncate text-[10px] text-slate-500">
          {person.nickname && person.name && person.name !== person.nickname ? `${person.name} · ` : ""}
          {person.email_masked || ""}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">{children}</div>
    </div>
  );
}

const smallButton =
  "rounded-lg border border-white/15 px-2.5 py-1 text-[10.5px] text-slate-300 transition hover:border-white/30 disabled:opacity-50";

export default function FriendsPanel() {
  const { user } = useAuth();
  const [tab, setTab] = useState("friends");
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);

  const load = useCallback(async () => {
    if (!user?.email) {
      setLoading(false);
      return;
    }
    try {
      setData(await getFriendOverview());
    } catch (err) {
      setError(err?.message || "친구 정보를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [user?.email]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (key, fn) => {
    setBusy(key);
    setError("");
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err?.message || "처리하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const runSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setBusy("search");
    setError("");
    try {
      setResults(await searchMembers({ data: { q } }));
      setSearched(true);
    } catch (err) {
      setError(err?.message || "회원을 찾지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  if (!user?.email) {
    return (
      <section className="panel rounded-3xl border border-white/10 bg-card p-4">
        <h2 className="text-sm font-semibold text-white">친구와 함께</h2>
        <p className="mt-3 text-[11.5px] text-slate-500">로그인하면 친구 기능을 사용할 수 있습니다.</p>
      </section>
    );
  }

  return (
    <section className="panel rounded-3xl border border-white/10 bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
        <Users className="h-4 w-4 text-fuchsia-300" /> 친구와 함께
      </h2>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-full border px-3 py-1.5 text-[11px] transition ${
              tab === item.id
                ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
            }`}
          >
            {item.label}
            {item.id === "incoming" && data.incoming.length > 0 && ` ${data.incoming.length}`}
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>
      )}

      <div className="mt-3">
        {loading ? (
          <p className="flex items-center gap-2 px-1 py-6 text-[11.5px] text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> 친구 정보를 불러오는 중…
          </p>
        ) : tab === "friends" ? (
          data.friends.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-[11.5px] text-slate-500">
              아직 친구가 없습니다. ‘찾기’에서 친구를 추가해 보세요.
            </p>
          ) : (
            <div className="space-y-1.5">
              {data.friends.map((person) => (
                <Person key={person.friendship_id} person={person}>
                  <button
                    type="button"
                    onClick={() =>
                      act(`remove:${person.friendship_id}`, () =>
                        removeFriend({ data: { friendshipId: person.friendship_id } }),
                      )
                    }
                    disabled={busy === `remove:${person.friendship_id}`}
                    className={smallButton}
                  >
                    {busy === `remove:${person.friendship_id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : "삭제"}
                  </button>
                </Person>
              ))}
            </div>
          )
        ) : tab === "incoming" ? (
          data.incoming.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-[11.5px] text-slate-500">
              받은 친구 요청이 없습니다.
            </p>
          ) : (
            <div className="space-y-1.5">
              {data.incoming.map((person) => (
                <Person key={person.friendship_id} person={person}>
                  <button
                    type="button"
                    onClick={() =>
                      act(`accept:${person.friendship_id}`, () =>
                        respondFriendRequest({ data: { friendshipId: person.friendship_id, accept: true } }),
                      )
                    }
                    disabled={busy === `accept:${person.friendship_id}`}
                    className="rounded-lg bg-cyan-400 px-2.5 py-1 font-display text-[10.5px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
                  >
                    수락
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      act(`reject:${person.friendship_id}`, () =>
                        respondFriendRequest({ data: { friendshipId: person.friendship_id, accept: false } }),
                      )
                    }
                    disabled={busy === `reject:${person.friendship_id}`}
                    className={smallButton}
                  >
                    거절
                  </button>
                </Person>
              ))}
            </div>
          )
        ) : tab === "outgoing" ? (
          data.outgoing.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-[11.5px] text-slate-500">
              보낸 친구 요청이 없습니다.
            </p>
          ) : (
            <div className="space-y-1.5">
              {data.outgoing.map((person) => (
                <Person key={person.friendship_id} person={person}>
                  <button
                    type="button"
                    onClick={() =>
                      act(`cancel:${person.friendship_id}`, () =>
                        cancelFriendRequest({ data: { friendshipId: person.friendship_id } }),
                      )
                    }
                    disabled={busy === `cancel:${person.friendship_id}`}
                    className={smallButton}
                  >
                    {busy === `cancel:${person.friendship_id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : "취소"}
                  </button>
                </Person>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") runSearch();
                  }}
                  maxLength={60}
                  placeholder="닉네임 · 이름으로 찾기"
                  className="w-full rounded-lg border border-white/10 bg-white/[0.03] py-2 pl-8 pr-3 text-[11.5px] text-white placeholder:text-slate-500 focus:border-cyan-400/40 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={runSearch}
                disabled={busy === "search"}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-[11px] text-slate-300 transition hover:border-cyan-400/40 disabled:opacity-50"
              >
                {busy === "search" && <Loader2 className="h-3 w-3 animate-spin" />} 검색
              </button>
            </div>

            {!searched ? (
              <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-[11.5px] text-slate-500">
                친구를 찾아보세요.
              </p>
            ) : results.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-[11.5px] text-slate-500">
                검색 결과가 없습니다.
              </p>
            ) : (
              <div className="space-y-1.5">
                {results.map((person) => (
                  <Person key={person.user_id} person={person}>
                    {person.relationship === "FRIEND" ? (
                      <span className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10.5px] text-emerald-200">
                        친구
                      </span>
                    ) : person.relationship === "PENDING_SENT" ? (
                      <span className="rounded-lg border border-white/15 px-2.5 py-1 text-[10.5px] text-slate-400">
                        요청 대기 중
                      </span>
                    ) : person.relationship === "PENDING_RECEIVED" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setTab("incoming");
                        }}
                        className={smallButton}
                      >
                        받은 요청 확인
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          act(`request:${person.user_id}`, () => sendFriendRequest({ data: { userId: person.user_id } }))
                        }
                        disabled={busy === `request:${person.user_id}`}
                        className="rounded-lg bg-cyan-400 px-2.5 py-1 font-display text-[10.5px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
                      >
                        {busy === `request:${person.user_id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : "친구 추가"}
                      </button>
                    )}
                  </Person>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}