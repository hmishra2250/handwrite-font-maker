import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * A link that fetches its page when somebody opens it. By itself, Next fetches the page of every link in sight, three requests
 * each. The one page that has to be there before the click is the app, so that it opens without the internet too: HomeSteps
 * and Sheet ask for it themselves.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
