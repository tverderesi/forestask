import type { Avatar } from "../entities/enrollment";

const paths = {
  sprout: "M24 36V23c-8 0-12-5-12-12 7 0 11 3 12 9 1-7 6-11 12-11-1 8-5 13-12 14",
  pine: "M24 37V30m-13 0h26L29 20h5L24 8 14 20h5Z",
  oak: "M24 36V25m0 0 7-6m-7 6-6-5m-5 5a6 6 0 0 1-4-10 7 7 0 0 1 9-5 7 7 0 0 1 12 0 7 7 0 0 1 9 6 6 6 0 0 1-4 10H13Z",
} as const satisfies Record<Avatar, string>;

export function AvatarIllustration({ avatar }: { avatar: Avatar }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-10 rounded-full bg-primary/10 p-1 text-primary" fill="none" stroke="currentColor" strokeWidth="2">
      <path d={paths[avatar]} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
