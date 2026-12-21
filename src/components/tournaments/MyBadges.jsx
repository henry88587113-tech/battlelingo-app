import { useCallback, useEffect, useState } from "react";
import { IdCard, ImagePlus, Loader2, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { getMyBadges } from "@/lib/badge-fns";
import { saveMyPhoto } from "@/lib/profile-fns";
import { PHOTO_ACCEPT, PHOTO_HINT, photoErrorMessage, preparePhoto } from "@/lib/profile";
import ParticipantBadge from "@/components/tournaments/ParticipantBadge";

// 마이페이지 "내 등록증" — 참가한 대회마다 내 배지를 보여 주고 PNG 로 내려받게 한다.
// 팀장이 아니라도 팀원 각자가 자기 등록증을 받는다(신청서 팀원 칸마다 참가번호 1개).
export default function MyBadges() {
  const { user } = useAuth();
  const [badges, setBadges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const rows = await getMyBadges({ data: {} });
      setBadges(Array.isArray(rows) ? rows : []);
    } catch {
      setBadges([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    load();
  }, [user?.id, load]);

  const uploadPhoto = async (file, key) => {
    if (!file) return;
    setUploading(key || "photo");
    setNotice("");
    try {
      // 폰 사진(고용량·HEIC)은 여기서 512px JPEG 로 줄여 올린다. 읽지 못하는 형식이면 안내 문구를 던진다.
      const prepared = await preparePhoto(file, 512);
      const uploaded = await base44.integrations.Core.UploadFile({ file: prepared });
      const url = uploaded?.file_url || uploaded?.file_uri || "";
      if (!url) throw new Error("사진 업로드에 실패했습니다.");
      // 프로필 저장은 서버 함수가 대신 한다(권한·중복 프로필 문제 없이).
      await saveMyPhoto({ data: { profile_image_url: url } });
      // 등록증에 바로 보이도록 화면 상태도 함께 갱신한다.
      setBadges((rows) => rows.map((row) => ({ ...row, photo: url })));
      setNotice("사진을 등록했습니다. 등록증에 바로 반영됩니다.");
      await load();
    } catch (error) {
      setNotice(photoErrorMessage(error, "사진을 등록하지 못했습니다."));
    } finally {
      setUploading("");
    }
  };

  if (loading) {
    return (
      <section className="panel flex items-center gap-2 px-4 py-4 text-[12px] text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 내 등록증을 준비하는 중…
      </section>
    );
  }
  if (!badges.length) return null;

  return (
    <section className="panel border-2 border-cyan-400/25 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-cyan-300">
            <IdCard className="h-3.5 w-3.5" /> Entry QR
          </p>
          <h2 className="mt-1 text-lg font-bold text-white">대회 입장 확인증 (QR)</h2>
          <p className="mt-0.5 text-[11px] text-slate-400">
            신청한 대회의 현장 입장용입니다. 대회 당일 운영진에게 보여 주세요. QR을 스캔하면 본인 확인 페이지가 열립니다.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" /> 새로고침
        </button>
      </div>

      {notice && (
        <p className="mt-2 rounded-lg border border-cyan-400/25 bg-cyan-400/[0.08] px-3 py-2 text-[11px] leading-relaxed text-cyan-100">
          {notice}
        </p>
      )}

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {badges.map((badge) => {
          const blocked = badge.photoRequired && !badge.photo;
          const key = `${badge.tournament.id}:${badge.number}`;
          const busy = uploading === key;
          return (
            <div key={key} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-white">{badge.tournament.name}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {badge.team} · {badge.name} · {badge.number}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 font-display text-[9px] tracking-[0.14em] text-emerald-200">
                  PARTICIPANT
                </span>
              </div>

              {blocked ? (
                <div className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/[0.08] px-3 py-3 text-[11px] leading-relaxed text-amber-100">
                  이 대회는 <strong>사진이 있어야 등록증을 발급</strong>합니다. 아래에서 본인 사진을 올려 주세요.
                  <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300/50 bg-amber-400/15 px-2.5 py-1.5 font-display text-[11px] font-semibold text-amber-100">
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                    사진 올리기
                    <input
                      type="file"
                      accept={PHOTO_ACCEPT}
                      className="hidden"
                      onChange={(event) => uploadPhoto(event.target.files?.[0], key)}
                    />
                  </label>
                  <p className="mt-1 text-[10px] text-amber-100/70">{PHOTO_HINT}</p>
                </div>
              ) : (
                <div className="mt-2 grid gap-2 sm:grid-cols-[200px_1fr]">
                  <div className="min-w-0">
                    <ParticipantBadge badge={badge} compact />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      이름 <strong className="text-slate-200">{badge.name}</strong> · 소속{" "}
                      <strong className="text-slate-200">{badge.team}</strong>
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      참가번호 <strong className="text-amber-200">{badge.number}</strong>
                    </p>
                    <label className="mt-1 inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-cyan-400/40 hover:text-white">
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                      {badge.photo ? "사진 바꾸기" : "사진 등록(선택)"}
                      <input
                        type="file"
                        accept={PHOTO_ACCEPT}
                        className="hidden"
                        onChange={(event) => uploadPhoto(event.target.files?.[0], key)}
                      />
                    </label>
                    <p className="text-[10px] text-slate-500">{PHOTO_HINT}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
