package api

import (
	"encoding/json"
	"encoding/xml"
	"github.com/gin-gonic/gin"
	"github.com/slotopol/server/game"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCatalogFormats(t *testing.T) {
	old := game.AlgList
	defer func() { game.AlgList = old }()
	game.AlgList = []*game.AlgInfo{{Aliases: []game.GameAlias{{Prov: "First"}}}, {Aliases: []game.GameAlias{{Prov: "Second"}}}}
	for _, accept := range []string{"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "application/json", "*/*", "application/xml"} {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest("GET", "/game/algs", nil)
		c.Request.Header.Set("Accept", accept)
		ApiGameAlgs(c)
		if accept == "application/xml" {
			var doc struct {
				List []game.AlgInfo `xml:"algorithm"`
			}
			if xml.Unmarshal(w.Body.Bytes(), &doc) != nil || len(doc.List) != 2 {
				t.Fatal(w.Body.String())
			}
		} else if !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") || !json.Valid(w.Body.Bytes()) {
			t.Fatal(accept, w.Body.String())
		}
	}
}
