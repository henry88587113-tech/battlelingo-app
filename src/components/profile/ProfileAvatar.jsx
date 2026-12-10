import { useState } from "react";
import { Image } from "@/components/ui/image";
import { avatarTone, initialsOf } from "@/lib/profile";
import { cn } from "@/lib/utils";

export { profileCountry } from "@/lib/profile";

// Photo when the player has one, initials otherwise (also the fallback when the
// photo fails to load).
export default function ProfileAvatar({ name, photo, color = "cyan", className, textClassName }) {
  const [failed, setFailed] = useState(false);
  const showPhoto = Boolean(photo) && !failed;

  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br",
        avatarTone(color),
        className,
      )}
    >
      {showPhoto ? (
        <Image
          src={photo}
          alt={name ? `${name} 프로필 사진` : "프로필 사진"}
          fittingType="fill"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className={cn("font-display font-bold text-[#05091a]", textClassName)}>{initialsOf(name)}</span>
      )}
    </span>
  );
}