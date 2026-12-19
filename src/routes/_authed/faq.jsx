import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import FaqList from "@/components/faq/FaqList";
import { FAQ_CSS } from "@/components/faq/faqStyles";
import { generalFaq } from "@/lib/faq";
import { useLang } from "@/lib/utils";

// 비로그인 방문자도 바로 읽는 초보자용 FAQ. /_authed 아래에 두어 왼쪽 메뉴·언어 선택기를
// 그대로 쓰지만, _authed.jsx 의 GUEST_PAGES 에 "/faq" 가 있어 로그인은 요구하지 않는다.
export const Route = createFileRoute("/_authed/faq")({
  head: () => ({
    meta: [
      { title: "자주 묻는 질문 · BATTLE LINGO" },
      {
        name: "description",
        content:
          "배틀링고 초보자용 FAQ. 앱 설치 없이 무료로 바로 시작하는 방법, 3초 로그인, 게임 진행 방식, 친구와 방 만들기, 소리·화면 문제 해결까지 한 번에.",
      },
    ],
  }),
  component: FaqPage,
});

function FaqPage() {
  const [lang] = useLang();
  const faq = generalFaq(lang);
  const [category, setCategory] = useState("all");

  const categories = useMemo(
    () => [
      { id: "all", label: faq.allLabel },
      ...["start", "login", "game", "friends", "help"].map((id) => ({ id, label: faq.categories[id] })),
    ],
    [faq],
  );

  const items = category === "all" ? faq.items : faq.items.filter((item) => item.cat === category);
  const countText = String(faq.countTemplate).replace("{n}", items.length);

  return (
    // pt-12 — 헤더 아래 고정으로 뜨는 '새 공지' 배너(상단 72px, 높이 약 42px)가
    // 첫 문구 HELP CENTER 와 겹치지 않도록 위쪽 여백을 확보한다(데스크톱·모바일 390×844, 2026-12-19).
    <div className="mx-auto w-full max-w-[900px] pb-16 pt-12">
      <style>{FAQ_CSS}</style>
      <section className="blfaq" dir={lang === "ar" ? "rtl" : "ltr"} aria-label={faq.title}>
        <div className="blfaq-head">
          <p className="blfaq-eyebrow">{faq.eyebrow}</p>
          <h1 className="blfaq-title">{faq.title}</h1>
          <p className="blfaq-sub">{faq.subtitle}</p>
        </div>

        <div className="blfaq-chips" role="group" aria-label={faq.title}>
          {categories.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={"blfaq-chip" + (category === entry.id ? " is-active" : "")}
              aria-pressed={category === entry.id}
              onClick={() => setCategory(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <p className="blfaq-count">{countText}</p>

        {items.length > 0 ? (
          <FaqList items={items} expandLabel={faq.expand} collapseLabel={faq.collapse} />
        ) : (
          <p className="blfaq-empty">{faq.empty}</p>
        )}

        <div className="blfaq-cta">
          <Link to="/community">
            <i aria-hidden="true">💬</i>
            <span>
              <strong>{faq.moreTitle}</strong>
              <span>{faq.moreBody}</span>
            </span>
          </Link>
          <Link to="/korean-battle">
            <i aria-hidden="true">🎮</i>
            <span>
              <strong>{faq.playButton}</strong>
              <span>battlelingo.com</span>
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
