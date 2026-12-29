import type { Item } from "./core";

export const sample =
  "We need a new website ASAP.\nMake it modern.\nMaybe a blog, too.";

export function exampleItems(): Item[] {
  return [
    {
      id: "r1",
      title: "New website",
      quote: "We need a new website",
      status: "confirmed",
      kind: "deliverable",
      action: null,
      why: "The client explicitly requested a website.",
    },
    {
      id: "r2",
      title: "Conditional: Blog",
      quote: "Maybe a blog, too.",
      status: "unclear",
      kind: "deliverable",
      action: null,
      why: "The word “maybe” leaves the blog outside committed work.",
    },
    {
      id: "i1",
      title: "What date should the site go live?",
      quote: "ASAP",
      status: "unclear",
      kind: "question",
      action: "ask",
      why: "ASAP gives no exact date.",
    },
    {
      id: "i2",
      title: "Which sites show the style you want?",
      quote: "modern",
      status: "unclear",
      kind: "question",
      action: "ask",
      why: "Modern could mean several different styles.",
    },
    {
      id: "i3",
      title: "Should the blog be part of the first release?",
      quote: "Maybe a blog, too.",
      status: "unclear",
      kind: "question",
      action: "ask",
      why: "The blog is optional.",
    },
    {
      id: "i4",
      title: "What budget should we work within?",
      quote: "",
      status: "missing",
      kind: "question",
      action: "ask",
      why: "The message does not specify a budget.",
    },
  ];
}
