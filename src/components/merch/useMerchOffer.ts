import { useCatalog } from '../../context/CatalogContext';
import { CHRISTMAS_OFFER_LABEL, OFFER_LABEL } from '../../data/merchPacks';
import { useEarlyBirdCountdown } from './EarlyBirdCountdown';

/** The bundle offer visitors should see now. Christmas takes over the wording while it is on. */
export function useMerchOffer() {
  const { christmasActive, earlyBirdActive, earlyBirdEndsAt } = useCatalog();
  const { expired } = useEarlyBirdCountdown(earlyBirdEndsAt);

  return {
    christmas: christmasActive,
    /** True when bundles are sold at the discounted (early-bird) prices */
    live: christmasActive || (earlyBirdActive && !expired),
    label: christmasActive ? CHRISTMAS_OFFER_LABEL : OFFER_LABEL,
    priceLabel: christmasActive ? 'Christmas Price' : '12.12 Price',
    /** Christmas ends when an admin switches it off, so there is no date to count down to */
    showCountdown: earlyBirdActive && !christmasActive,
    endsAt: earlyBirdEndsAt,
  };
}
