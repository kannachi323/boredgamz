import type { Identity } from "@misty/sdk";
import { AgentFace, Avatar, AvatarFallback } from "@misty/ui";
import type { ComponentProps } from "react";
import type { Player, Tone } from "../tables/model";

type AvatarSize = NonNullable<ComponentProps<typeof AgentFace>["size"]>;
type ItemTone = NonNullable<ComponentProps<typeof AgentFace>["tone"]>;

const tones: Record<Tone, ItemTone> = {
  red: "red",
  orange: "orange",
  yellow: "amber",
  green: "green",
  blue: "blue",
  purple: "violet",
  gray: "sand",
};

export const itemTone = (tone: Tone | null | undefined): ItemTone => (tone ? tones[tone] : "sand");

const initial = (name: string) => name.trim().slice(0, 1).toLocaleUpperCase() || "?";

export function PlayerFace({ player, size = "default" }: { player: Pick<Player, "name" | "tone" | "agent">; size?: AvatarSize }) {
  if (player.agent) {
    return (
      <AgentFace size={size} tone={itemTone(player.tone)}>
        {initial(player.name)}
      </AgentFace>
    );
  }
  return (
    <Avatar size={size} tone={itemTone(player.tone)}>
      <AvatarFallback>{initial(player.name)}</AvatarFallback>
    </Avatar>
  );
}

export function identityPlayer(identity: Identity): Pick<Player, "name" | "tone" | "agent"> {
  return {
    name: identity.agent?.name ?? identity.name,
    tone: (identity.tone as Tone | null) ?? null,
    agent: Boolean(identity.agent),
  };
}
