import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Colors } from "@/constants";
import { Logger } from "@/utilities/logger";
import { store } from "@/redux/store";

class ErrorBoundary extends React.Component<{ children: React.ReactNode }> {
  state = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    Logger.error("LASO application error:", error, errorInfo);
  }

  handleRestart = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const colors = Colors[store.getState().theme.mode];
      return (
        <View style={[styles.container, { backgroundColor: colors.tokens.background.canvas }]}>
          <Text style={[styles.title, { color: colors.tokens.text.primary }]}>Oops! Something went wrong</Text>
          <Text style={[styles.message, { color: colors.tokens.text.secondary }]}>{this.state.errorMessage}</Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.tokens.action.primary }]}
            onPress={this.handleRestart}
          >
            <Text style={[styles.buttonText, { color: colors.tokens.action.onPrimary }]}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 10,
  },
  message: {
    textAlign: "center",
    marginBottom: 20,
  },
  button: {
    padding: 15,
    borderRadius: 8,
  },
  buttonText: {
    fontWeight: "bold",
  },
});

export default ErrorBoundary;
