import { useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import InstallGuideDialog from "@/components/layout/InstallGuideDialog";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { startInstall } from "@/lib/openInstall";
import { useLang } from "@/lib/utils";

const DISMISS_KEY = "bl.install.banner.dismissed.v1";

/**
 * 홈 화면의 `📲 앱 설치` 카드.
 * 모바일 헤더의 아이콘 버튼과 달리 글자까지 보여 주므로, 처음 온 사람도 바로 찾는다.
 * 이미 설치된 상태(standalone)나 사용자가 닫은 경우에는 아무것도 그리지 않는다.
 */
export default function InstallBanner() {
  const { installed, ios, promptInstall } = useInstallPrompt();
  const [installLang] = useLang();
  const [guideOpen, setGuideOpen] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (installed || dismissed) return null;

  const close = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* noop */
    }
  };

  const install = async () => {
    if (startInstall(installLang)) return;
    const accepted = await promptInstall();
    if (!accepted) setGuideOpen(true);
  };

  return (
    <>
      <section
        aria-label="앱 설치 안내"
        className="panel relative overflow-hidden border-cyan-400/25 bg-gradient-to-br from-cyan-500/12 via-transparent to-violet-600/12 p-3.5 sm:p-4"
      >
        <button
          type="button"
          onClick={close}
          aria-label="설치 안내 닫기"
          className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-lg text-slate-500 transition hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-400/30">
            <Smartphone className="h-5 w-5" />
          </span>
          {/* 모바일에서는 설치 버튼이 다음 줄 왼쪽으로 내려간다 — 화면 오른쪽 아래 플로팅 버튼(AI·🐛)과
              겹치지 않게 하려는 것(2026-12-17 재검수 #37758). */}
          <div className="min-w-0 flex-1 basis-[calc(100%-56px)] sm:basis-auto">
            <p className="font-display text-[9px] uppercase tracking-[0.2em] text-cyan-300/80">Install App</p>
            <p className="mt-0.5 truncate text-sm font-semibold text-white">📲 배틀링고를 앱으로 설치</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
              홈 화면에 추가하면 주소창 없이 전체 화면으로 열리고, 공지·대회 시작 알림도 받습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={install}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-3 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300 sm:ml-auto sm:px-4"
          >
            {ios ? <Share className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
            앱 설치
          </button>
        </div>
      </section>
      <InstallGuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}
