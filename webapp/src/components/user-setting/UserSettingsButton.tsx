import { Settings2Icon } from "lucide-react";
import { Button } from "../ui/button";

// クエストボードのユーザー設定ボタン
export default function UserSettingsButton({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}) {
  return (
    <Button
      type="button"
      variant="settingsIcon"
      size="icon-round"
      className="absolute top-[7px] right-[39px] z-[6] max-quest-stacked:right-3"
      aria-label="ユーザー設定を開く"
      title="ユーザー設定"
      onClick={onOpenSettings}
    >
      <Settings2Icon aria-hidden="true" />
    </Button>
  );
}
