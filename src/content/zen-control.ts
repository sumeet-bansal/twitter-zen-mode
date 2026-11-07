/** The tab's view of zen mode, shared by the shortcuts and the tree button. */
export interface ZenControl {
  isOn(): boolean;
  toggle(): void;
}
