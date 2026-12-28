import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import * as contestApi from '../../api/endpoints/fashionContestCustomer';
import { confirm } from '../ecommerce/toast';
import { ctxOf } from './d2i';

// A picture of their own: there is one, and it is not just the contest's banner (old test data has that).
export const isOwnImage = (url, contest) => !!url && url !== contest?.banner_image;

// Taking part means having submitted your own image: an entry without one does not count, so they can still submit.
const fetchEntered = (contest) => contestApi.getLeaderboard(contest.id, ctxOf(contest).orgId)
  .then((r) => (r.data?.mine || []).find((m) => m.status !== 'rejected' && isOwnImage(m.photo_url, contest)) || null);

// Has this visitor submitted a look to the contest? ("joined" alone is not enough: they may have joined and not
// entered yet.) entered: null until known. A rejected entry does not count, so they can enter again.
// entry: their latest submitted entry (photo_url, status...), or null.
// check(): asks the server again unless the answer is already yes; false when it cannot be reached.
export default function useEntered(contest, active = true, reloadKey = 0) {
  const [entered, setEntered] = useState(null);
  const [entry, setEntry] = useState(null);
  useFocusEffect(useCallback(() => {
    if (!contest || !active) return undefined;
    let live = true;
    fetchEntered(contest)
      .then((m) => { if (live) { setEntry(m); setEntered(!!m); } })
      .catch(() => { if (live) setEntered((v) => v ?? false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contest, active, reloadKey]));
  const check = async () => {
    if (entered) return true;
    try {
      const m = await fetchEntered(contest);
      setEntry(m);
      setEntered(!!m);
      return !!m;
    } catch { return false; }
  };
  return { entered, entry, check };
}

// "You have already participated" with a way to the scoreboard (Your Performance).
export const showAlreadyIn = async (navigation, contest) => {
  const see = await confirm({ title: 'Already participated', message: 'You have already participated in this contest. See your votes and rank on the scoreboard.', confirmText: 'See Scoreboard', cancelText: 'Close' });
  if (see) navigation.navigate('D2IPerformance', { contest });
};
