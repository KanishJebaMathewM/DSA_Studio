import { Link } from "@tanstack/react-router";
import { Crown } from "lucide-react";
import { Button } from "@/components/ui/button";

export function GoProLink() {
  return (
    <Button asChild size="sm" className="go-pro-button shrink-0 gap-1 px-2 sm:gap-1.5 sm:px-3">
      <Link to="/pricing" search={{}}>
        <Crown aria-hidden="true" className="size-3.5" />
        Go Pro
      </Link>
    </Button>
  );
}
