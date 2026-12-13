import { ORDER_STATUSES } from './types';

export { ORDER_STATUSES };

/** One colour per status, used on the Orders page and the dashboard. */
export const STATUS_BADGES: Record<string, string> = {
  'Unfulfilled': 'bg-amber-500/10 text-amber-700 border-amber-500/20',
  'Fulfilled': 'bg-purple-500/10 text-purple-700 border-purple-500/20',
  'Pickup Pending': 'bg-cyan-500/10 text-cyan-700 border-cyan-500/20',
  'In Transit': 'bg-indigo-500/10 text-indigo-700 border-indigo-500/20',
  'Delivered': 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20',
  'Cancelled': 'bg-red-500/10 text-red-700 border-red-500/20',
  'RTO': 'bg-orange-500/10 text-orange-800 border-orange-500/30',
};

/** What each status means, shown as a tooltip. */
export const STATUS_HELP: Record<string, string> = {
  'Unfulfilled': 'New order, not packed yet',
  'Fulfilled': 'Packed and the label is ready',
  'Pickup Pending': 'Booked with the courier, waiting for pickup',
  'In Transit': 'With the courier',
  'Delivered': 'Reached the customer',
  'Cancelled': 'Cancelled — stock goes back on the shelf',
  'RTO': 'Coming back to the shop. Stock returns only when you mark it received.',
};

export const CHANNEL_LABELS: Record<string, string> = {
  website: 'Website',
  amazon: 'Amazon',
  flipkart: 'Flipkart',
  meesho: 'Meesho',
};

export const CHANNEL_BADGES: Record<string, string> = {
  website: 'bg-[#FBF5E6] text-[#996515] border-[#B8860B]/30',
  amazon: 'bg-orange-50 text-orange-800 border-orange-400/40',
  flipkart: 'bg-blue-50 text-blue-800 border-blue-400/40',
  meesho: 'bg-pink-50 text-pink-800 border-pink-400/40',
};
