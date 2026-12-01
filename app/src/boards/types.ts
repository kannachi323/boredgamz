import type { ActionInput, Seat, TableState } from "../tables/model";

export interface BoardProps {
  state: TableState;
  seat: Seat | null;
  bottom: Seat;
  canMove: boolean;
  onAct: (input: ActionInput) => void;
  look?: string;
}
