import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import * as contestApi from '../../api/endpoints/fashionContestCustomer';
import { confirm } from '../ecommerce/toast';
import { ctxOf } from './d2i';

const fetchEntered = (contest) => contestApi.getLeaderboard(contest.id, ctxOf(contest).orgId)
  .then((r) => (r.data?.mine || []).some((m) => m.status !== 'rejected'));

// Has this visitor submitted a look to the contest? ("joined" alone is not enough: they may have joined and not
// entered yet.) entered: null until known. A rejected entry does not count, so they can enter again.
// check(): asks the server again unless the answer is already yes; false when it cannot be reached.
export default function useEntered(contest, active = true, reloadKey = 0) {
  const [entered, setEntered] = useState(null);
  useFocusEffect(useCallback(() => {
    if (!contest || !active) return undefined;
    let live = true;
    fetchEntered(contest)
      .then((v) => { if (live) setEntered(v); })
      .catch(() => { if (live) setEntered((v) => v ?? false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contest, active, reloadKey]));
  const check = async () => {
    if (entered) return true;
    try {
      const v = await fetchEntered(contest);
      setEntered(v);
      return v;
    } catch { return false; }
  };
  return { entered, check };
}

// "You have already participated" with a way to the scoreboard (Your Performance).
export const showAlreadyIn = async (navigation, contest) => {
  const see = await confirm({ title: 'Already participated', message: 'You have already participated in this contest. See your votes and rank on the scoreboard.', confirmText: 'See Scoreboard', cancelText: 'Close' });
  if (see) navigation.navigate('D2IPerformance', { contest });
};
