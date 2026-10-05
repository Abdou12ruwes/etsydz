import SellerShell from "@/components/SellerShell";

// Shared seller layout: providers + site header/footer + the persistent
// vertical sidebar live here, so every /seller/* page keeps the same
// navigation without duplicating it. Pages render content only.
export default function SellerLayout({ children }) {
  return <SellerShell>{children}</SellerShell>;
}
