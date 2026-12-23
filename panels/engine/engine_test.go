package engine_test

import (
	"context"
	"encoding/json"
	"github.com/slotopol/server/cmd"
	"github.com/slotopol/server/game"
	"github.com/slotopol/server/panels/engine"
	"testing"
)

func TestRegisteredGames(t *testing.T) {
	if _, err := cmd.LoadInternalYaml(context.Background()); err != nil {
		t.Fatal(err)
	}
	cmd.UpdateAlgList()
	entries := engine.Catalog()
	if len(entries) != len(game.GameFactory) || len(entries) == 0 {
		t.Fatal("catalog does not match factories")
	}
	for _, entry := range entries {
		t.Run(entry.Alias, func(t *testing.T) {
			for i := range 50 {
				result, err := engine.Play(entry.Alias, []int64{100, 200, 500, 1000, 2000, 5000}[i%6], []int{1, 21, 35, 67, 80})
				if err != nil {
					t.Fatal(err)
				}
				if _, err = json.Marshal(result); err != nil {
					t.Fatal(err)
				}
				if entry.Keno {
					if len(result.Draw) != 20 || result.Hits > 5 {
						t.Fatal("incorrect draw")
					}
					continue
				}
				if len(result.Frames) == 0 {
					t.Fatal("missing frame")
				}
				var paid int64
				for _, f := range result.Frames {
					if len(f.Grid) != entry.Width || len(f.Grid[0]) != entry.Height {
						t.Fatalf("expected %dx%d, got %dx%d", entry.Width, entry.Height, len(f.Grid), len(f.Grid[0]))
					}
					paid += f.Paid
				}
				if paid != result.Paid {
					t.Fatal("incorrect total")
				}
			}
		})
	}
}
