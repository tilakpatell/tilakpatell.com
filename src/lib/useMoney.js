import { useSyncExternalStore } from 'react';
import { moneyNow, onMoney } from './money';

// The money of the ship you fly (lib/money.js), for a component that shows a sum: it draws again as
// the ship's money changes, and what it draws under it with it.
export const useMoney = () => useSyncExternalStore(onMoney, moneyNow, moneyNow);
