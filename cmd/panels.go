package cmd

import (
	"github.com/slotopol/server/panels"
	"github.com/spf13/cobra"
)

func init() {
	var dir string
	var port int
	command := &cobra.Command{
		Use: "panels", Short: "Run the local player lobby and admin console with demo credits",
		Args: cobra.NoArgs,
		RunE: func(*cobra.Command, []string) error {
			ctx := Startup()
			if _, err := LoadInternalYaml(ctx); err != nil {
				return err
			}
			if err := LoadExternalYaml(ctx); err != nil {
				return err
			}
			UpdateAlgList()
			CheckAlgList()
			return panels.Serve(ctx, dir, port)
		},
	}
	command.Flags().StringVar(&dir, "data", ".panel-data", "directory for panel accounts and play history")
	command.Flags().IntVar(&port, "port", 3000, "local HTTP port")
	rootCmd.AddCommand(command)
}
