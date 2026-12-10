import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { firebaseWebConfig } from "@/lib/firebase.server";

export const getFirebaseConfig = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => firebaseWebConfig());