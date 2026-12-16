import { useRef, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { uniqueStrings } from '../lib/text';

interface TagInputProps {
  values: string[];
  onChange: (values: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  label: string;
  id?: string;
}

export function TagInput({ values, onChange, suggestions = [], placeholder = '输入后按回车添加', label, id }: TagInputProps) {
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const lower = new Set(values.map((value) => value.toLocaleLowerCase()));
  const filtered = suggestions
    .filter((item) => !lower.has(item.toLocaleLowerCase()))
    .filter((item) => !input.trim() || item.toLocaleLowerCase().includes(input.trim().toLocaleLowerCase()))
    .slice(0, 8);

  const add = (raw: string) => {
    const parts = raw.split(/[,，、\n]/).map((part) => part.trim()).filter(Boolean);
    if (!parts.length) return;
    onChange(uniqueStrings([...values, ...parts]));
    setInput('');
  };

  const remove = (value: string) => onChange(values.filter((item) => item !== value));

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
      event.preventDefault();
      add(input);
    } else if (event.key === 'Backspace' && !input && values.length) {
      event.preventDefault();
      remove(values[values.length - 1]);
    } else if (event.key === 'Escape') {
      setInput('');
      inputRef.current?.blur();
    }
  };

  return (
    <div className="token-field-wrap">
      <div
        className="token-field"
        onClick={() => inputRef.current?.focus()}
        role="group"
        aria-label={label}
      >
        {values.map((value) => (
          <span className="token" key={value}>
            <span>{value}</span>
            <button
              type="button"
              aria-label={`移除 ${value}`}
              onClick={(event) => {
                event.stopPropagation();
                remove(value);
              }}
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={id}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => {
              setFocused(false);
              if (input.trim()) add(input);
            }, 120);
          }}
          placeholder={values.length ? '' : placeholder}
          aria-label={label}
          autoComplete="off"
        />
      </div>
      {focused && filtered.length > 0 ? (
        <div className="token-suggestions" role="listbox" aria-label={`${label}建议`}>
          {filtered.map((item) => (
            <button
              type="button"
              key={item}
              role="option"
              aria-selected="false"
              onMouseDown={(event) => {
                event.preventDefault();
                add(item);
              }}
              onClick={() => add(item)}
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
