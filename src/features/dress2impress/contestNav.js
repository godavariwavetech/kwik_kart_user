import { store } from '../../store';

// Inside a store-created contest "home" is that contest: go back to its first tab (closing whatever is on top of it).
// False when no contest is open, so the caller carries on with its normal target.
export function backToContest(navigation) {
  if (!store.getState().ecommerce.activeContest) return false;
  navigation.popTo('D2IContest', { homeAt: Date.now() }, { merge: true });
  return true;
}

// Where shopping carries on after an order, or from an empty cart: the contest it came from (its first tab), else the
// exhibition it came from. False = plain store shopping, so the caller goes to the store's home.
export function backToShopping(navigation, exhibitionId) {
  if (backToContest(navigation)) return true;
  const contest = (navigation.getState?.()?.routes || []).some((r) => {
    const ex = r.name === 'D2IContest' && r.params?.contest?.exhibition_id;
    return !!ex && (!exhibitionId || Number(ex) === Number(exhibitionId));
  });
  if (contest) navigation.popTo('D2IContest', { homeAt: Date.now() }, { merge: true });
  else if (exhibitionId) navigation.popTo('ExhibitionHome', { exhibitionId });
  else return false;
  return true;
}
