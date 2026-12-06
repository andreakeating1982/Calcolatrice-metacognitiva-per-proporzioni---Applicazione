import * as Select from '@radix-ui/react-select';
import { ChevronDown } from 'lucide-react';

export type BoxModeValue = '' | 'guided' | 'free';
type Props = {
  options: ReadonlyArray<{ value: BoxModeValue; label: string }>;
  value: BoxModeValue;
  onChange: (value: BoxModeValue) => void;
  disabled: boolean;
};

// Solo nei browser che non permettono di impaginare il popup nativo.
// Radix gestisce focus, frecce, lettori di schermo, tocco e chiusura esterna.
export default function BoxModeMenuFallback({ options, value, onChange, disabled }: Props) {
  const title = options[0].label;
  return (
    <Select.Root value={value || 'none'} disabled={disabled} onValueChange={key => {
      onChange(key === 'guided' || key === 'free' ? key : '');
    }}>
      <Select.Trigger className="clone-action-main" id="modalita-svolgimento-select" data-testid="select-modalita-box"
        aria-label={title} aria-describedby={value ? 'modalita-nota' : undefined}>
        <ChevronDown size={16} aria-hidden="true" /><span>{title}</span>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="clone-mode-menu" aria-label={title} position="popper" side="bottom" align="center" sideOffset={2} collisionPadding={6} sticky="always">
          <Select.Viewport>
            {options.map(option => (
              <Select.Item key={option.value} value={option.value || 'none'} className="clone-mode-option">
                <Select.ItemText>{option.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
