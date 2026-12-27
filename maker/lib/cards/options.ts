/** Build switches keep the original small collections available for a rollback. */
const release = process.env.NEXT_PUBLIC_CARDS ?? "all";
export const CARDS = release !== "off";
const extras = CARDS && release !== "core";
export const PHOTO = extras && process.env.NEXT_PUBLIC_CARD_PHOTO !== "off";
export const PRINT = extras && process.env.NEXT_PUBLIC_CARD_PRINT !== "off";
export const STORY = extras && process.env.NEXT_PUBLIC_CARD_STORY !== "off";
export const CREDIT = extras && process.env.NEXT_PUBLIC_CARD_CREDIT !== "off";
export const REMEMBER = extras && process.env.NEXT_PUBLIC_CARD_REMEMBER !== "off";
export const LAYERS = extras && release === "all" && process.env.NEXT_PUBLIC_CARD_LAYERS !== "off";

export type CardImage = { canvas: HTMLCanvasElement; x: number; y: number };
export type Shape = "post" | "story";

function card(title: string, example: string, photos: number, ...occasions: string[]) {
  return { title, example, photos, occasions };
}

export const designs = {
  garden: card("Thank you", "Ma, thanks for the ride home. I needed that hour with you.", 0, "Thanks", "Family"),
  cake: card("Birthday", "Happy birthday, Jo!\nI still owe you a midnight dosa.", 0, "Birthday", "Friends"),
  photo: card("Photo postcard", "Our first trip on a one-way ticket.", 1, "Travel", "Friends"),
  duo: card("Then and now", "Ten years. Same sofa.", 2, "Love", "Milestones", "Family"),
  jam: card("Strawberry jam", "For your Sunday toast.\nLove, Nana", 0, "Gifts", "Family", "Thanks"),
  portrait: card("Birthday portrait", "Look who's five!", 1, "Birthday", "Family"),
  booth: card("Photo booth", "Three tries.\nStill us.", 3, "Friends", "Love"),
  things: card("Little things", "I miss our walks to the corner shop.", 0, "Friends", "Everyday"),
  instant: card("A moment together", "You picked me.", 1, "Everyday", "Friends"),
  letter: card("Love letter", "You still make me miss my stop.", 0, "Love"),
  grid: card("Camera roll", "Sunday at home with you.", 4, "Travel", "Friends"),
  fireworks: card("You did it", "Dr Sen!\nI've waited years to say that.", 0, "Milestones", "Birthday"),
  note: card("Just because", "I saved you the crispy corner.\n\nIt's in the oven.", 0, "Everyday", "Gifts", "Thanks"),
  sunrise: card("Good luck", "First day, new city.\nCall on your way in.\nLove, Dad", 0, "Milestones", "Travel"),
  lemons: card("Come over", "Sunday lunch?\nOur place at one.\nBring the guitar.", 0, "Invitations", "Friends"),
  recipe: card("Family recipe", "Nani's lime soda\n\nJuice of 1 lime\n2 tsp sugar\nA pinch of salt\n\nStir over ice. Top up with cold soda.", 0, "Family", "Gifts"),
  bloom: card("In full bloom", "Mum, you grew a garden in me.", 1, "Family", "Love", "Thanks"),
  stamp: card("Air mail", "Wish you were here, Sam.", 1, "Travel", "Friends"),
  night: card("Under the stars", "Meet me on the roof at nine.", 1, "Love", "Invitations"),
  keepsake: card("Family keepsake", "Pip, the day we met.", 1, "Family", "Gifts"),
  sunbeam: card("Golden hour", "One last swim before home.", 1, "Travel", "Everyday"),
  film: card("Weekend reel", "Two days in Goa.", 3, "Travel", "Friends"),
  album: card("Our album", "Our little family.", 5, "Family", "Milestones"),
  confetti: card("Year in colour", "Here's to the next one!", 6, "Milestones", "Birthday"),
};
export type Design = keyof typeof designs;
export const catalog = Object.keys(designs) as Design[];
export const featured = catalog.slice(0, 12);
const original: Design[] = ["garden", "note", "photo", "cake"];
export const choices = (release === "all" ? catalog : original).filter(d => CARDS && (PHOTO || !designs[d].photos));
export const occasions = [...new Set(choices.flatMap(d => designs[d].occasions))].sort();
export const photoCount = (n: number) => n === 0 ? "No photo" : n === 1 ? "1 photo" : `${n} photos`;
export const availableDesign = (value: string | null) => choices.find(d => d === value);

const key = (id: string) => "card-design-v1:" + id;
export function firstDesign(id: string): Design {
  try {
    if (REMEMBER) return availableDesign(localStorage.getItem(key(id))) ?? "garden";
  } catch { /* Storage is optional. */ }
  return "garden";
}
export function rememberDesign(id: string, design: Design) {
  if (REMEMBER) try { localStorage.setItem(key(id), design); } catch { /* Private browsing. */ }
}
export function clearDesign(id: string) {
  try { localStorage.removeItem(key(id)); } catch { /* Nothing available. */ }
}
