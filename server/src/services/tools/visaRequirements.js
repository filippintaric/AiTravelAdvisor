// Unlike weather.js/exchangeRate.js, there is no reliable free API for visa
// requirements. Rather than skip the tool or fake a lookup, it honestly
// reports that no live source is available and instructs the model to
// answer from general knowledge while telling the traveler to verify
// officially - the model still gets to decide how to phrase that to them.
export function getVisaRequirements({ nationality, destination } = {}) {
  if (!nationality || !destination) {
    return { error: 'Both "nationality" and "destination" are required.' };
  }

  return {
    nationality,
    destination,
    liveDataAvailable: false,
    notice:
      'No authoritative live visa-requirement source is available to this tool. Answer using your general knowledge of typical visa policy for this nationality/destination pair, but you must clearly tell the traveler that this is not a live lookup and that they should verify current requirements with the destination country\'s embassy, consulate, or official e-visa portal before traveling - visa rules change and depend on factors (passport type, purpose of trip, length of stay, connecting flights) this tool cannot check.',
  };
}
