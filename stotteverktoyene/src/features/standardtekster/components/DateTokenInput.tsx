import type { SxProps, Theme } from "@mui/material/styles";
import DatePickerPanel from "./DatePickerPanel";
import TokenPopover from "./TokenPopover";

type Props = {
  /** Token-navnet, DATO eller DATO_MND. */
  label: string;
  /** Teksten som havner i meldingen. Tom til noe er valgt. */
  value: string;
  /** yyyy-mm-dd for datofeltet. Utelates når tokenet bare tar måned. */
  dateIso?: string;
  /** yyyy-mm for månedsfeltet. */
  monthIso: string;
  onPickDate?: (iso: string) => void;
  onPickMonth: (iso: string) => void;
  sx: SxProps<Theme>;
};

/** DATO- og DATO_MND-token: klikk på tokenet i teksten for å velge. */
export default function DateTokenInput({ label, value, sx, ...picker }: Props) {
  return (
    <TokenPopover label={label} value={value} sx={sx}>
      {(close, focusRef) => <DatePickerPanel {...picker} onDone={close} focusRef={focusRef} />}
    </TokenPopover>
  );
}
