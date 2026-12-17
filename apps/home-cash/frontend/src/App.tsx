import { ProductShell, useAuth } from "@river-poker-lab/web-kit";
import { HomeCashPanel } from "./components/HomeCashPanel";

export default function App() {
  const auth = useAuth();
  return (
    <ProductShell eyebrow="RIVER HOME CASH" title="Home Cash Game" description="Track buy-ins, rebuys, and payouts for your home game.">
      {auth.user && <HomeCashPanel ownerId={auth.user.id} preview={auth.preview === true} />}
    </ProductShell>
  );
}
