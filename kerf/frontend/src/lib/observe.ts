/** Whoever has the link of an invitation can use it, so its secret part never leaves the page. The name of the route stays. */
export function hideInvites<T>(event: T): T {
  return JSON.parse(JSON.stringify(event).replace(/(\/invite\/)(?!:)[^/?#"\\\s]+/g, "$1hidden")) as T;
}
