import { useCallback, useEffect, useState } from "react";
import { sendRoomChat, subscribeRoomChat } from "@/lib/rtdbRoomChat";

export function useRoomChat(code) {
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setMessages([]);
    setError("");
    if (!code) return undefined;
    return subscribeRoomChat(
      code,
      (rows) => setMessages(rows),
      () => setError("채팅을 불러오지 못했습니다."),
    );
  }, [code]);

  const send = useCallback(
    async (message) => {
      if (!code) return false;
      const result = await sendRoomChat(code, message);
      return Boolean(result);
    },
    [code],
  );

  return { messages, error, send };
}