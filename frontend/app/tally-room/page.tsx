import { Offline } from "@/components/offline";
import { TallyRoom } from "@/components/tally-room";
import { load } from "@/lib/backend";
import { TALLY_ROWS, type Tally } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tally Room" };

export default async function TallyRoomPage() {
  const loaded = await load<Tally>(`/tally?limit=${TALLY_ROWS}`);
  return loaded.state === "ok" ? <TallyRoom initial={loaded.data} /> : <Offline heading="Tally Room" />;
}
