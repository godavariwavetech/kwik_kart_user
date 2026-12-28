import { store } from '../../store';

// Inside a store-created contest "home" is that contest: go back to its first tab (closing whatever is on top of it).
// False when no contest is open, so the caller carries on with its normal target.
export function backToContest(navigation) {
  if (!store.getState().ecommerce.activeContest) return false;
  navigation.popTo('D2IContest', { homeAt: Date.now() }, { merge: true });
  return true;
}
