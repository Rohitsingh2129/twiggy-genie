/** Where people can go after logging in or saving their profile. `next` comes
 *  from the address, so it is only compared with this list, never used itself. */
const NEXT_PAGES = ["/home", "/chat", "/checkout"] as const;
export type NextPage = (typeof NEXT_PAGES)[number];

export const readNext = (value: unknown): NextPage => NEXT_PAGES.find((page) => page === value) ?? "/home";
export const withNext = (path: "/login" | "/signup", next: NextPage) => `${path}?next=${next}`;
export const welcomeHref = (next: NextPage) => `/profile?welcome=1&next=${next}`;
