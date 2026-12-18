import * as orgsApi from '../../api/endpoints/orgs';
import { setActiveOrg } from '../../store/slices/authSlice';
import { resolveOrgLanding, landingFor } from '../ecommerce/orgLanding';
import { primeFashionFlag } from '../ecommerce/fashionStore';

// Open a store this login already belongs to, straight from Discovery Home: the same steps Switch
// Organizations runs for a store -- read the role in THIS store, set it active, reset the stack onto
// its landing. (No detour through the org list.)
export async function openStore(orgId, navigation, dispatch) {
  const res = await orgsApi.myOrgs();
  const mine = (res.data.orgs || []).find((o) => o.id === orgId);
  const role = await resolveOrgLanding(orgId, mine?.role_key || null, dispatch);
  await primeFashionFlag(orgId); // so the store's tabs are right on arrival
  dispatch(setActiveOrg(orgId));
  navigation.reset({ index: 0, routes: [landingFor(role, orgId)] });
}
