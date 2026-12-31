import { buildAlphaPayload } from "../../utils/alphaScreener";

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const forceRefresh = query.force === "1";
  return buildAlphaPayload(forceRefresh);
});
