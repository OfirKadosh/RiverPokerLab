import { ProductShell, useAuth } from "@river-poker-lab/web-kit";
import { BankrollPanel } from "./components/BankrollPanel";

export default function App() {
  const auth = useAuth();
  return (
    <ProductShell eyebrow="RIVER BANKROLL" title="Bankroll" description="Track poker results, deposits and withdrawals.">
      <BankrollPanel preview={auth.preview === true} />
    </ProductShell>
  );
}
