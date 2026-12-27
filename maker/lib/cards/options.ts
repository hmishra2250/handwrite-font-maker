/** Defaults for the static site. A base build keeps the existing font maker alone. */
const release = process.env.NEXT_PUBLIC_CARDS ?? "launch";
export const CARDS = release !== "off";
const extras = CARDS && release !== "core";
export const PHOTO = extras && process.env.NEXT_PUBLIC_CARD_PHOTO !== "off";
export const PRINT = extras && process.env.NEXT_PUBLIC_CARD_PRINT !== "off";
export const STORY = extras && process.env.NEXT_PUBLIC_CARD_STORY !== "off";
export const CREDIT = extras && process.env.NEXT_PUBLIC_CARD_CREDIT !== "off";
export const REMEMBER = extras && process.env.NEXT_PUBLIC_CARD_REMEMBER !== "off";

export const designs = {
  garden: { title: "Thank you", example: "Ma, thanks for the ride home. I needed that hour with you." },
  note: { title: "Just because", example: "I saved you the crispy corner.\n\nIt's in the oven." },
  photo: { title: "Photo postcard", example: "Our first trip on a one-way ticket." },
  cake: { title: "Birthday", example: "Happy birthday, Jo!\nI still owe you a midnight dosa." },
  sunrise: { title: "Good luck", example: "First day, new city.\nCall on your way in.\nLove, Dad" },
  lemons: { title: "Come over", example: "Sunday lunch?\nOur place at one.\nBring the guitar." },
  fireworks: { title: "You did it", example: "Dr Sen!\nI've waited years to say that." },
  recipe: { title: "Family recipe", example: "Nani's lime soda\n\nJuice of 1 lime\n2 tsp sugar\nA pinch of salt\n\nStir over ice. Top up with cold soda." },
} as const;
export type Design = keyof typeof designs;
export type Shape = "post" | "story";
export const choices = (Object.keys(designs) as Design[]).filter((d) =>
  d === "photo" ? PHOTO : ["garden", "note", "cake"].includes(d) || release === "all",
);

const key = (id: string) => "card-design-v1:" + id;
export function firstDesign(id: string): Design {
  try {
    if (REMEMBER) {
      const saved = localStorage.getItem(key(id));
      return choices.find((d) => d === saved) ?? "garden";
    }
  } catch { /* Storage is optional. */ }
  return "garden";
}
export function rememberDesign(id: string, design: Design) {
  if (REMEMBER) try { localStorage.setItem(key(id), design); } catch { /* Private browsing. */ }
}
export function clearDesign(id: string) {
  try { localStorage.removeItem(key(id)); } catch { /* Nothing available. */ }
}
