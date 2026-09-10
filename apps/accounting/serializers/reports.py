"""
Plain (non-`ModelSerializer`) shapes for the report services' own dicts
— mirrors `apps.pos.serializers.session.POSSessionSummarySerializer`'s
established precedent for "this isn't one row of any single model".
"""

from rest_framework import serializers


class GeneralLedgerLineSerializer(serializers.Serializer):
    journal_entry_id = serializers.UUIDField()
    journal_number = serializers.CharField()
    entry_date = serializers.DateField()
    description = serializers.CharField()
    debit = serializers.DecimalField(max_digits=16, decimal_places=4)
    credit = serializers.DecimalField(max_digits=16, decimal_places=4)
    running_balance = serializers.DecimalField(max_digits=16, decimal_places=4)


class GeneralLedgerSerializer(serializers.Serializer):
    account_code = serializers.SerializerMethodField()
    account_name = serializers.SerializerMethodField()
    opening_balance = serializers.DecimalField(max_digits=16, decimal_places=4)
    closing_balance = serializers.DecimalField(max_digits=16, decimal_places=4)
    total_debit = serializers.DecimalField(max_digits=16, decimal_places=4)
    total_credit = serializers.DecimalField(max_digits=16, decimal_places=4)
    lines = GeneralLedgerLineSerializer(many=True)

    def get_account_code(self, obj):
        return obj["account"].code

    def get_account_name(self, obj):
        return obj["account"].name


class TrialBalanceRowSerializer(serializers.Serializer):
    account_code = serializers.CharField()
    account_name = serializers.CharField()
    debit_total = serializers.DecimalField(max_digits=16, decimal_places=4)
    credit_total = serializers.DecimalField(max_digits=16, decimal_places=4)
    debit_balance = serializers.DecimalField(max_digits=16, decimal_places=4)
    credit_balance = serializers.DecimalField(max_digits=16, decimal_places=4)


class TrialBalanceSerializer(serializers.Serializer):
    as_of_date = serializers.DateField(allow_null=True)
    rows = TrialBalanceRowSerializer(many=True)
    total_debit_balance = serializers.DecimalField(max_digits=16, decimal_places=4)
    total_credit_balance = serializers.DecimalField(max_digits=16, decimal_places=4)
    is_balanced = serializers.BooleanField()


class PLAccountRowSerializer(serializers.Serializer):
    account_code = serializers.SerializerMethodField()
    account_name = serializers.SerializerMethodField()
    amount = serializers.DecimalField(max_digits=16, decimal_places=4)

    def get_account_code(self, obj):
        return obj["account"].code

    def get_account_name(self, obj):
        return obj["account"].name


class ProfitAndLossSerializer(serializers.Serializer):
    date_from = serializers.DateField()
    date_to = serializers.DateField()
    revenue_rows = PLAccountRowSerializer(many=True)
    total_revenue = serializers.DecimalField(max_digits=16, decimal_places=4)
    cogs_amount = serializers.DecimalField(max_digits=16, decimal_places=4)
    gross_profit = serializers.DecimalField(max_digits=16, decimal_places=4)
    expense_rows = PLAccountRowSerializer(many=True)
    total_operating_expenses = serializers.DecimalField(max_digits=16, decimal_places=4)
    net_profit = serializers.DecimalField(max_digits=16, decimal_places=4)


class BalanceSheetSerializer(serializers.Serializer):
    as_of_date = serializers.DateField(allow_null=True)
    asset_rows = PLAccountRowSerializer(many=True)
    total_assets = serializers.DecimalField(max_digits=16, decimal_places=4)
    liability_rows = PLAccountRowSerializer(many=True)
    total_liabilities = serializers.DecimalField(max_digits=16, decimal_places=4)
    equity_rows = PLAccountRowSerializer(many=True)
    current_year_earnings = serializers.DecimalField(max_digits=16, decimal_places=4)
    total_equity = serializers.DecimalField(max_digits=16, decimal_places=4)
    is_balanced = serializers.BooleanField()
