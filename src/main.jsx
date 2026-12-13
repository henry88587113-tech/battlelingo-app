import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import "./index.css";
import "./start.js";
import "./lib/installux.js";
import { router, queryClient } from "./router.jsx";
import { bootPromiseRef } from "@/api/localClient";
import { captureSalesRef } from "./lib/salesLead";

// 영업사원 링크(?ref=사원코드)로 들어온 방문자는 90일간 기억한다.
captureSalesRef();

// 저장소(Firestore/로컬)를 먼저 정한 뒤 첫 화면을 그린다. Firebase 설정이 없으면 곧바로 로컬 모드로 뜬다.
bootPromiseRef.finally(() => {
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
});
