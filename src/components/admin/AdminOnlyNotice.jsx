import { ShieldAlert } from "lucide-react";

export default function AdminOnlyNotice() {
  return (
    <div className="panel mx-auto max-w-lg px-6 py-10 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-amber-400/30 bg-amber-400/10">
        <ShieldAlert className="h-5 w-5 text-amber-300" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-white">관리자 전용 화면입니다</h2>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">운영진 계정으로 로그인해 주세요.</p>
    </div>
  );
}