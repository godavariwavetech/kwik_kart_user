import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setUserLocation } from "../../store/slices/ecommerceSlice";

// Static build: no GPS and no location permission. The buyer "browses" from one fixed demo
// location, which every mock product is serviceable from.
export const DEMO_LOCATION = {
  lat: 17.385,
  lng: 78.4867,
  source: "address",
  label: "Hyderabad",
};

export function refreshUserLocation(dispatch) {
  dispatch(setUserLocation(DEMO_LOCATION));
  return Promise.resolve(DEMO_LOCATION);
}

// Kept for parity with the full app -- nothing in the static build ever blocks on location.
export const LOCATION_BLOCKING = [];

export function useSupermartLocation() {
  const dispatch = useDispatch();
  const loc = useSelector((s) => s.ecommerce.userLocation);
  useEffect(() => {
    if (!loc) refreshUserLocation(dispatch);
  }, [dispatch, loc]);
}

export function isValidDeliveryRadius(value) {
  const s = String(value ?? "").trim();
  const n = Number(s);
  return s !== "" && Number.isFinite(n) && n > 0 && n < 1000;
}

// Buyer-facing wording for a backend `serviceability` reason.
export function serviceabilityText(reason) {
  switch (reason) {
    case "ok":
      return "Available for delivery";
    case "out_of_range":
      return "Not Serviceable at your location";
    case "no_store_location":
      return "Not Serviceable — store location not set";
    case "no_delivery_radius":
      return "Not Serviceable — seller hasn't set a delivery area";
    default:
      return null;
  }
}
