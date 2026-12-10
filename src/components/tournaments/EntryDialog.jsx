import { useState } from "react";
import { Check, Loader2, Mail, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AGE_BANDS } from "@/lib/tournament";
import { registerEntry, verifyEntry } from "@/lib/tournament-fns";

const inputClass =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-400/50";

export default function EntryDialog({ tournamentId, entry, teams = [], onDone, label = "참가 신청" }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState("form");
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [entryId, setEntryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    nickname: entry?.nickname || "",
    country: entry?.country || "대한민국",
    age_band: entry?.age_band || "20s",
    school: entry?.school || "",
    team_label: entry?.team_label || "",
    privacy_consent: Boolean(entry?.privacy_consent),
  });

  const patch = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async () => {
    setError("");
    if (form.nickname.trim().length < 2) return setError("닉네임을 2자 이상 입력해 주세요.");
    if (!form.country.trim()) return setError("국가를 입력해 주세요.");
    if (!form.privacy_consent) return setError("개인정보(연령대) 공개에 동의해 주세요.");
    setBusy(true);
    try {
      const result = await registerEntry({ data: { tournamentId, ...form, nickname: form.nickname.trim() } });
      setDemoCode(result.code);
      setEntryId(result.entry.id);
      setStep("code");
      onDone?.();
    } catch (err) {
      setError(err?.message || "참가 신청을 완료하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError("");
    if (code.trim().length < 4) return setError("6자리 인증 코드를 입력해 주세요.");
    setBusy(true);
    try {
      await verifyEntry({ data: { entryId, code: code.trim() } });
      setStep("done");
      onDone?.();
    } catch (err) {
      setError(err?.message || "인증에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 font-display text-[11px] font-semibold text-[#04101a] transition hover:bg-cyan-300"
        >
          <ShieldCheck className="h-3.5 w-3.5" /> {label}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md border-white/10 bg-[#0a1228] text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-base text-white">
            {step === "form" ? "참가 신청" : step === "code" ? "이메일 인증" : "신청 완료"}
          </DialogTitle>
        </DialogHeader>

        {step === "form" && (
          <div className="space-y-2.5">
            <p className="text-[11px] leading-relaxed text-slate-400">
              입력한 정보로 공식 Entry가 생성됩니다. 관리자 승인 후 예선 예약이 열립니다.
            </p>
            <Field label="닉네임">
              <input className={inputClass} value={form.nickname} onChange={(event) => patch("nickname", event.target.value)} maxLength={20} placeholder="아레나 닉네임" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="국가">
                <input className={inputClass} value={form.country} onChange={(event) => patch("country", event.target.value)} maxLength={40} />
              </Field>
              <Field label="연령대">
                <select className={inputClass} value={form.age_band} onChange={(event) => patch("age_band", event.target.value)}>
                  {AGE_BANDS.map((band) => (
                    <option key={band.value} value={band.value} className="bg-[#0a1228]">
                      {band.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="학교 / 소속">
              <input className={inputClass} value={form.school} onChange={(event) => patch("school", event.target.value)} maxLength={60} placeholder="선택 입력" />
            </Field>
            {teams.length > 0 && (
              <Field label="소속 팀">
                <select className={inputClass} value={form.team_label} onChange={(event) => patch("team_label", event.target.value)}>
                  <option value="" className="bg-[#0a1228]">선택 안 함</option>
                  {teams.map((team) => (
                    <option key={team} value={team} className="bg-[#0a1228]">
                      {team}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <label className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400">
              <input
                type="checkbox"
                checked={form.privacy_consent}
                onChange={(event) => patch("privacy_consent", event.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-cyan-400"
              />
              공개 명단에 닉네임·국가·연령대가 표시되는 것에 동의합니다. 이메일과 소속은 공개되지 않습니다.
            </label>
            {error && <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>}
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} 위 정보로 신청
            </button>
          </div>
        )}

        {step === "code" && (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.07] px-3 py-2.5">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
              <div>
                <p className="text-[11px] text-slate-300">인증 코드를 이메일로 보냈습니다. (데모 환경에서는 아래 코드가 표시됩니다)</p>
                <p className="mt-1 font-display text-lg font-bold tracking-[0.3em] text-cyan-200">{demoCode}</p>
              </div>
            </div>
            <Field label="6자리 인증 코드">
              <input
                className={`${inputClass} text-center font-display tracking-[0.4em]`}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                placeholder="000000"
              />
            </Field>
            {error && <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>}
            <button
              type="button"
              onClick={verify}
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} 인증 완료
            </button>
          </div>
        )}

        {step === "done" && (
          <div className="space-y-3 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-emerald-400/40 bg-emerald-400/15">
              <Check className="h-6 w-6 text-emerald-300" />
            </span>
            <p className="text-sm font-semibold text-white">이메일 인증이 완료되었습니다</p>
            <p className="text-[11px] leading-relaxed text-slate-400">
              관리자가 참가를 승인하면 공식 Entry가 생성되고 예선 예약이 열립니다. 대회 가이드에서 진행 상황을 확인하세요.
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex w-full items-center justify-center rounded-xl border border-white/15 px-4 py-2.5 text-xs text-slate-200 transition hover:bg-white/5"
            >
              닫기
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-slate-500">{label}</span>
      {children}
    </label>
  );
}