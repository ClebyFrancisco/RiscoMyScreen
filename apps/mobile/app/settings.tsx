import { Pressable, StyleSheet, Text, View } from "react-native";
import { useState } from "react";
import { colors } from "../src/theme";
import { getInputMode, setInputMode, type InputMode } from "../src/settings/inputMode";

const options: Array<{ id: InputMode; label: string; hint: string }> = [
  { id: "pen", label: "Caneta", hint: "Usa a stylus quando o tablet informar o tipo de ponteiro." },
  { id: "touch", label: "Dedo", hint: "Aceita toque com o dedo." },
  { id: "both", label: "Caneta + dedo", hint: "Padrão. Não assume que o aparelho tenha pressão." },
];

export default function SettingsScreen() {
  const [mode, setMode] = useState<InputMode>(getInputMode());

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Entrada</Text>
      <Text style={styles.hint}>
        A implementação respeita o que o tablet reporta. Pressão da caneta não é obrigatória.
      </Text>
      {options.map((option) => (
        <Pressable
          key={option.id}
          style={styles.choice}
          onPress={() => {
            setInputMode(option.id);
            setMode(option.id);
          }}
        >
          <View style={[styles.radio, mode === option.id && styles.radioOn]} />
          <View style={styles.copy}>
            <Text style={styles.label}>{option.label}</Text>
            <Text style={styles.meta}>{option.hint}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.ink,
    padding: 20,
    gap: 12,
  },
  title: {
    color: colors.paper,
    fontSize: 24,
    fontWeight: "700",
  },
  hint: {
    color: colors.muted,
    lineHeight: 20,
    marginBottom: 8,
  },
  choice: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.navy,
    alignItems: "flex-start",
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.amber,
    marginTop: 2,
  },
  radioOn: {
    backgroundColor: colors.amber,
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  label: {
    color: colors.paper,
    fontWeight: "700",
    fontSize: 16,
  },
  meta: {
    color: colors.muted,
  },
});
