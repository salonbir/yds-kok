using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace YdsApp.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class NoDailyMinutes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DailyMinutes",
                table: "study_goals");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "DailyMinutes",
                table: "study_goals",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }
    }
}
