// The rules of the leaderboard in words. The numbers come from packages/shared/boost.json, which a test keeps equal
// to what the server enforces (services/app/src/boost-rules.mjs).
import data from '../../../../packages/shared/boost.json';

export const OPEN = data.open;
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const RANGE = { usd: [`US$${data.usd.min}`, `US$${data.usd.max}`], inr: [inr(data.inr.min), inr(data.inr.max)] };
export const RULES: { q: string; a: string }[] = [
  { q: 'Listing is free', a: 'You list a project from the app. We look at every project, and at every change to one, before it shows here. A listing stays until you take it down.' },
  { q: 'Money decides the top, and only the top', a: 'A boost is a one-time payment. A project\'s place is the sum of the boosts paid for it this week. More than one adds up. On the same sum, who paid first stands higher. Projects without a boost follow, newest first.' },
  { q: 'Each week starts again', a: 'The week runs from Monday to Sunday in UTC. In India that is from Monday 05:30. A boost counts in the week in which the payment is confirmed. Then every amount goes back to zero, and last week\'s first three stay on a small list.' },
  { q: 'Everybody sees the amount', a: 'The sum a project was boosted with stands next to it, for anyone to read. Who paid it does not.' },
  { q: 'What you can pay', a: `A whole amount from ${RANGE.usd[0]} to ${RANGE.usd[1]}, or from ${RANGE.inr[0]} to ${RANGE.inr[1]}, as often as you like. To compare the two we count ${inr(data.inrPerUsd)} as US$1. We set that rate by hand, and it is the same for everyone. Tax comes on top and does not count.` },
  { q: 'What a boost buys', a: 'A place on this board, and nothing else. Not visitors, users, buyers or a job. It changes nothing about your plan in Flexmywork either.' },
  { q: 'Number 1 is promoted', a: 'One project at a time: on our homepage, in the blog and in the app. If its place was paid for, it says Promoted and the amount. If nobody paid this week, the first on the leaderboard is shown and it says so. Everyone sees the same one. Nothing about the person looking is used to choose it.' },
  { q: 'Money back', a: 'A boost that was shown is not paid back. If we take your project down, we pay back what you paid for it in that week. The law may give you more rights than this, and we do not take those away. Money that is given back stops counting here.' },
];
