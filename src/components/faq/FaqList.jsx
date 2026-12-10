import { useState } from "react";
import { ChevronDown } from "lucide-react";

// 질문 아코디언 한 묶음. 대회 FAQ와 일반 FAQ가 같은 모양을 쓴다.
// 한 번에 여러 개를 펼칠 수 있고, 처음에는 첫 질문만 펼쳐 둔다.
export default function FaqList({ items = [], expandLabel = "", collapseLabel = "", numbered = true, startOpen = true }) {
  const [open, setOpen] = useState(() => {
    const first = items[0];
    return startOpen && first ? new Set([first.id]) : new Set();
  });

  const toggle = (id) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="blfaq-list">
      {items.map((item, index) => {
        const isOpen = open.has(item.id);
        const panelId = "blfaq-panel-" + item.id;
        const buttonId = "blfaq-btn-" + item.id;
        return (
          <div key={item.id} className={"blfaq-item" + (isOpen ? " is-open" : "")}>
            <button
              id={buttonId}
              type="button"
              className="blfaq-btn"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => toggle(item.id)}
            >
              {numbered && <span className="blfaq-num" aria-hidden="true">{index + 1}</span>}
              <span className="blfaq-q">{item.q}</span>
              <ChevronDown className="blfaq-caret" aria-hidden="true" />
              <span className="sr-only">{isOpen ? collapseLabel : expandLabel}</span>
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              aria-hidden={!isOpen}
              className={"blfaq-panel" + (isOpen ? " is-open" : "")}
            >
              <div className="blfaq-panel-inner">
                <div className="blfaq-a">
                  {item.a && <p className="blfaq-lead">{item.a}</p>}
                  {Array.isArray(item.points) && item.points.length > 0 && (
                    <ul className="blfaq-points">
                      {item.points.map((point, pointIndex) => (
                        <li key={pointIndex}>{point}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
