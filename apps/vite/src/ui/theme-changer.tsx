import themesObject from "daisyui/src/theming/themes";
import { Select, SelectProps } from "@/ui/select";
import {
  ChangeEvent,
  ChangeEventHandler,
  ReactNode,
  createContext,
  useContext,
  useState,
} from "react";

interface ThemeContextProps {
  theme: keyof typeof themesObject | null | undefined;
  setTheme: (theme: keyof typeof themesObject | null | undefined) => void;
  handleThemeChange: ChangeEventHandler<HTMLSelectElement>;
}
const ThemeContext = createContext<ThemeContextProps>({
  theme: undefined,
  setTheme: () => {},
  handleThemeChange: () => {},
});

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context.theme) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};

export const ThemeProvider = ({
  children,
}: {
  children: ReactNode | ReactNode[];
}) => {
  const initialState = getInitialThemeState();
  const [theme, setTheme] = useState<
    keyof typeof themesObject | null | undefined
  >(initialState);
  const handleThemeChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setTheme(e.target.value as keyof typeof themesObject);
    try {
      localStorage.setItem("theme", e.target.value);
    } catch {
      // Changing the theme still works when preference storage is blocked.
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, handleThemeChange }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const ThemeChanger = (
  { placeholder = "Theme", ...props }: Omit<SelectProps, "onChange" | "value"> & { placeholder?: string },
) => {
  const { theme, handleThemeChange } = useContext(ThemeContext);
  const themes = Object.keys(themesObject);

  if (!theme || !handleThemeChange) {
    throw new Error("ThemeChanger must be used within a ThemeProvider");
  }

  return (
    <Select onChange={handleThemeChange} value={theme} {...props}>
      <>
        <option disabled>{placeholder}</option>
        {themes.map((theme) => (
          <option key={theme} value={theme}>
            {theme}
          </option>
        ))}
      </>
    </Select>
  );
};

function getInitialThemeState(): keyof typeof themesObject {
  let theme: string | null = null;
  try {
    theme = localStorage.getItem("theme");
  } catch {
    // Retain the system color scheme if the browser blocks preferences.
  }
  const themes = Object.keys(themesObject);
  const isPreferredThemeDark = window.matchMedia(
    "(prefers-color-scheme: dark)",
  ).matches;
  if (theme && themes.includes(theme)) {
    return theme as keyof typeof themesObject;
  } else if (isPreferredThemeDark) {
    return "dark";
  } else {
    return "light";
  }
}
