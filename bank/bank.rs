use std::collections::HashMap;
use std::fmt;

use comfy_table::modifiers::UTF8_ROUND_CORNERS;
use comfy_table::presets::{UTF8_FULL, UTF8_FULL_CONDENSED};
use comfy_table::{Attribute, Cell, CellAlignment, Color, Table};
use console::{style, Term};
use dialoguer::theme::ColorfulTheme;
use dialoguer::{Input, Select};

// ───────────────────────── Formatting helpers ─────────────────────────

fn format_money(amount: u64) -> String {
    let digits = amount.to_string();
    let mut out = String::with_capacity(digits.len() + digits.len() / 3);
    for (idx, ch) in digits.chars().rev().enumerate() {
        if idx > 0 && idx % 3 == 0 {
            out.push(',');
        }
        out.push(ch);
    }
    let formatted: String = out.chars().rev().collect();
    format!("${formatted}")
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        let head: String = s.chars().take(max.saturating_sub(1)).collect();
        format!("{head}…")
    }
}

// ───────────────────────── Domain ─────────────────────────

#[derive(Debug, Clone)]
enum Transaction {
    Deposit(u64),
    Withdrawal(u64),
    TransferIn(u64),
    TransferOut(u64),
}

impl Transaction {
    fn type_label(&self) -> &'static str {
        match self {
            Transaction::Deposit(_) => "DEPOSIT",
            Transaction::Withdrawal(_) => "WITHDRAW",
            Transaction::TransferIn(_) => "XFER IN",
            Transaction::TransferOut(_) => "XFER OUT",
        }
    }

    fn amount(&self) -> u64 {
        match self {
            Transaction::Deposit(a)
            | Transaction::Withdrawal(a)
            | Transaction::TransferIn(a)
            | Transaction::TransferOut(a) => *a,
        }
    }

    fn is_credit(&self) -> bool {
        matches!(self, Transaction::Deposit(_) | Transaction::TransferIn(_))
    }
}

#[derive(Debug, Clone)]
struct TransactionRecord {
    sender: String,
    receiver: String,
    kind: Transaction,
    valid: bool,
}

#[derive(Debug)]
enum BankError {
    InsufficientFunds,
    InvalidAmount,
    AccountNotFound,
    SameAccountTransfer,
}

impl fmt::Display for BankError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            BankError::InsufficientFunds => write!(f, "Insufficient funds for this transaction."),
            BankError::InvalidAmount => write!(f, "Amount must be greater than zero."),
            BankError::AccountNotFound => write!(f, "Account ID not found."),
            BankError::SameAccountTransfer => {
                write!(f, "Cannot transfer funds to the same account.")
            }
        }
    }
}

impl std::error::Error for BankError {}

#[derive(Clone, Copy)]
enum Action {
    Create,
    Deposit,
    Withdraw,
    Transfer,
    History,
    AllAccounts,
    AllOperations,
    Exit,
}

impl Action {
    const ALL: [Action; 8] = [
        Action::Create,
        Action::Deposit,
        Action::Withdraw,
        Action::Transfer,
        Action::History,
        Action::AllAccounts,
        Action::AllOperations,
        Action::Exit,
    ];

    fn label(self) -> &'static str {
        match self {
            Action::Create => "➕  Create Account",
            Action::Deposit => "💰  Deposit Funds",
            Action::Withdraw => "💸  Withdraw Funds",
            Action::Transfer => "🔁  Transfer Funds",
            Action::History => "📄  Account History",
            Action::AllAccounts => "🏦  All Bank Accounts",
            Action::AllOperations => "📚  All Bank Operations",
            Action::Exit => "🚪  Exit System",
        }
    }
}

struct Account {
    id: u32,
    owner: String,
    balance: u64,
    transfers: Vec<TransactionRecord>,
}

impl Account {
    fn new(id: u32, owner: String, balance: u64) -> Self {
        let mut account = Self {
            id,
            owner: owner.clone(),
            balance,
            transfers: Vec::new(),
        };

        if balance > 0 {
            account.transfers.push(TransactionRecord {
                sender: "Initial Deposit".to_string(),
                receiver: format!("#{id} ({owner})"),
                kind: Transaction::Deposit(balance),
                valid: true,
            });
        }

        account
    }

    fn deposit(&mut self, amount: u64) -> Result<TransactionRecord, BankError> {
        if amount == 0 {
            return Err(BankError::InvalidAmount);
        }

        self.balance += amount;
        let record = TransactionRecord {
            sender: "External".to_string(),
            receiver: format!("#{} ({})", self.id, self.owner),
            kind: Transaction::Deposit(amount),
            valid: true,
        };
        self.transfers.push(record.clone());

        Ok(record)
    }

    fn withdraw(&mut self, amount: u64) -> Result<TransactionRecord, BankError> {
        if amount == 0 {
            return Err(BankError::InvalidAmount);
        }

        if amount > self.balance {
            let record = TransactionRecord {
                sender: format!("#{} ({})", self.id, self.owner),
                receiver: "External".to_string(),
                kind: Transaction::Withdrawal(amount),
                valid: false,
            };
            self.transfers.push(record);
            return Err(BankError::InsufficientFunds);
        }

        self.balance -= amount;
        let record = TransactionRecord {
            sender: format!("#{} ({})", self.id, self.owner),
            receiver: "External".to_string(),
            kind: Transaction::Withdrawal(amount),
            valid: true,
        };
        self.transfers.push(record.clone());

        Ok(record)
    }
}

struct Bank {
    accounts: HashMap<u32, Account>,
    operations: Vec<TransactionRecord>,
    next_id: u32,
}

impl Bank {
    fn new() -> Self {
        Self {
            accounts: HashMap::new(),
            operations: Vec::new(),
            next_id: 1,
        }
    }

    fn seed_mock_data(&mut self) {
        let alice = self.create_account("Alice Martin".to_string(), 2_500);
        let bob = self.create_account("Bob Chen".to_string(), 1_200);
        let clara = self.create_account("Clara Silva".to_string(), 4_800);
        let david = self.create_account("David Ross".to_string(), 300);

        let _ = self.deposit(alice, 500);
        let _ = self.withdraw(bob, 200);
        let _ = self.transfer(clara, alice, 750);
        let _ = self.transfer(alice, david, 400);
        let _ = self.withdraw(david, 1_000);
        let _ = self.transfer(bob, clara, 350);
    }

    fn create_account(&mut self, owner: String, initial_balance: u64) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        let account = Account::new(id, owner.clone(), initial_balance);

        if initial_balance > 0 {
            self.operations.push(TransactionRecord {
                sender: "Initial Deposit".to_string(),
                receiver: format!("#{id} ({owner})"),
                kind: Transaction::Deposit(initial_balance),
                valid: true,
            });
        }

        self.accounts.insert(id, account);
        id
    }

    fn deposit(&mut self, id: u32, amount: u64) -> Result<u64, BankError> {
        let account = self.accounts.get_mut(&id).ok_or(BankError::AccountNotFound)?;
        let record = account.deposit(amount)?;
        self.operations.push(record);
        Ok(account.balance)
    }

    fn withdraw(&mut self, id: u32, amount: u64) -> Result<u64, BankError> {
        let account = self.accounts.get_mut(&id).ok_or(BankError::AccountNotFound)?;
        match account.withdraw(amount) {
            Ok(record) => {
                self.operations.push(record);
                Ok(account.balance)
            }
            Err(BankError::InsufficientFunds) => {
                if let Some(last) = account.transfers.last() {
                    self.operations.push(last.clone());
                }
                Err(BankError::InsufficientFunds)
            }
            Err(err) => Err(err),
        }
    }

    fn transfer(&mut self, from_id: u32, to_id: u32, amount: u64) -> Result<(), BankError> {
        if from_id == to_id {
            return Err(BankError::SameAccountTransfer);
        }
        if amount == 0 {
            return Err(BankError::InvalidAmount);
        }
        if !self.accounts.contains_key(&from_id) || !self.accounts.contains_key(&to_id) {
            return Err(BankError::AccountNotFound);
        }

        let from_label = format!("#{from_id} ({})", self.accounts[&from_id].owner);
        let to_label = format!("#{to_id} ({})", self.accounts[&to_id].owner);

        if self.accounts[&from_id].balance < amount {
            let failed_record = TransactionRecord {
                sender: from_label,
                receiver: to_label,
                kind: Transaction::TransferOut(amount),
                valid: false,
            };
            if let Some(sender) = self.accounts.get_mut(&from_id) {
                sender.transfers.push(failed_record.clone());
            }
            self.operations.push(failed_record);
            return Err(BankError::InsufficientFunds);
        }

        if let Some(sender) = self.accounts.get_mut(&from_id) {
            sender.balance -= amount;
            sender.transfers.push(TransactionRecord {
                sender: from_label.clone(),
                receiver: to_label.clone(),
                kind: Transaction::TransferOut(amount),
                valid: true,
            });
        }

        if let Some(receiver) = self.accounts.get_mut(&to_id) {
            receiver.balance += amount;
            receiver.transfers.push(TransactionRecord {
                sender: from_label.clone(),
                receiver: to_label.clone(),
                kind: Transaction::TransferIn(amount),
                valid: true,
            });
        }

        self.operations.push(TransactionRecord {
            sender: from_label,
            receiver: to_label,
            kind: Transaction::TransferOut(amount),
            valid: true,
        });

        Ok(())
    }

    fn get_account(&self, id: u32) -> Result<&Account, BankError> {
        self.accounts.get(&id).ok_or(BankError::AccountNotFound)
    }

    fn all_accounts(&self) -> Vec<&Account> {
        let mut list: Vec<&Account> = self.accounts.values().collect();
        list.sort_by_key(|acc| acc.id);
        list
    }

    fn all_operations(&self) -> &[TransactionRecord] {
        &self.operations
    }

    fn total_liquidity(&self) -> u64 {
        self.accounts.values().map(|acc| acc.balance).sum()
    }
}

// ───────────────────────── Rendering ─────────────────────────

fn header_cell(text: &str) -> Cell {
    Cell::new(text)
        .add_attribute(Attribute::Bold)
        .fg(Color::Cyan)
}

fn print_banner(bank: &Bank) {
    let mut table = Table::new();
    table.load_preset(UTF8_FULL).apply_modifier(UTF8_ROUND_CORNERS);
    table.add_row(vec![
        Cell::new("◈ RUST LEDGER BANK")
            .add_attribute(Attribute::Bold)
            .fg(Color::White),
        Cell::new("CLI Core Banking System")
            .fg(Color::DarkGrey)
            .set_alignment(CellAlignment::Right),
    ]);
    table.add_row(vec![
        Cell::new(format!("Accounts: {}", bank.accounts.len())).fg(Color::Cyan),
        Cell::new(format!(
            "Total Liquidity: {}",
            format_money(bank.total_liquidity())
        ))
        .add_attribute(Attribute::Bold)
        .fg(Color::Green)
        .set_alignment(CellAlignment::Right),
    ]);
    println!("{table}");
}

fn print_section_header(title: &str) {
    println!("\n{}", style(format!("▸ {title}")).magenta().bold());
}

fn print_success(msg: &str) {
    println!("  {} {}", style("✔").green().bold(), style(msg).green());
}

fn print_error(msg: &str) {
    println!("  {} {}", style("✖").red().bold(), style(msg).red());
}

fn records_table(records: &[TransactionRecord], numbered: bool) -> Table {
    let mut table = Table::new();
    table
        .load_preset(UTF8_FULL_CONDENSED)
        .apply_modifier(UTF8_ROUND_CORNERS);

    let mut headers = Vec::new();
    if numbered {
        headers.push(header_cell("#"));
    }
    headers.extend([
        header_cell("Status"),
        header_cell("Type"),
        header_cell("Amount").set_alignment(CellAlignment::Right),
        header_cell("From"),
        header_cell("To"),
    ]);
    table.set_header(headers);

    for (idx, record) in records.iter().enumerate() {
        let (status, status_color) = if record.valid {
            ("● OK", Color::Green)
        } else {
            ("✖ FAIL", Color::Red)
        };
        let (sign, amount_color) = if record.kind.is_credit() {
            ("+", Color::Green)
        } else {
            ("-", Color::Red)
        };

        let mut row = Vec::new();
        if numbered {
            row.push(Cell::new(idx + 1).fg(Color::DarkGrey));
        }
        row.extend([
            Cell::new(status).fg(status_color),
            Cell::new(record.kind.type_label()),
            Cell::new(format!("{sign}{}", format_money(record.kind.amount())))
                .fg(amount_color)
                .set_alignment(CellAlignment::Right),
            Cell::new(&record.sender),
            Cell::new(&record.receiver),
        ]);
        table.add_row(row);
    }

    table
}

fn print_statement_header(account: &Account) {
    let mut table = Table::new();
    table.load_preset(UTF8_FULL).apply_modifier(UTF8_ROUND_CORNERS);
    table.add_row(vec![
        Cell::new(format!("#{}  {}", account.id, account.owner))
            .add_attribute(Attribute::Bold)
            .fg(Color::White),
        Cell::new(format!("Balance: {}", format_money(account.balance)))
            .add_attribute(Attribute::Bold)
            .fg(Color::Green)
            .set_alignment(CellAlignment::Right),
    ]);
    println!("{table}");
}

fn print_accounts_table(accounts: &[&Account], total: u64) {
    let mut table = Table::new();
    table
        .load_preset(UTF8_FULL_CONDENSED)
        .apply_modifier(UTF8_ROUND_CORNERS);
    table.set_header(vec![
        header_cell("ID"),
        header_cell("Owner"),
        header_cell("Balance").set_alignment(CellAlignment::Right),
        header_cell("Txns").set_alignment(CellAlignment::Right),
    ]);

    for acc in accounts {
        table.add_row(vec![
            Cell::new(format!("#{}", acc.id)).fg(Color::Cyan),
            Cell::new(truncate(&acc.owner, 24)),
            Cell::new(format_money(acc.balance))
                .fg(Color::Green)
                .set_alignment(CellAlignment::Right),
            Cell::new(acc.transfers.len()).set_alignment(CellAlignment::Right),
        ]);
    }

    table.add_row(vec![
        Cell::new(""),
        Cell::new("TOTAL")
            .add_attribute(Attribute::Bold)
            .fg(Color::White),
        Cell::new(format_money(total))
            .add_attribute(Attribute::Bold)
            .fg(Color::Green)
            .set_alignment(CellAlignment::Right),
        Cell::new(""),
    ]);

    println!("{table}");
}

// ───────────────────────── Prompts ─────────────────────────

fn pick_account(bank: &Bank, prompt: &str) -> dialoguer::Result<Option<u32>> {
    let accounts = bank.all_accounts();
    if accounts.is_empty() {
        print_error("No accounts available yet.");
        return Ok(None);
    }

    let items: Vec<String> = accounts
        .iter()
        .map(|a| {
            format!(
                "#{:<3} {:<22} {:>12}",
                a.id,
                truncate(&a.owner, 22),
                format_money(a.balance)
            )
        })
        .collect();

    let theme = ColorfulTheme::default();
    let selection = Select::with_theme(&theme)
        .with_prompt(prompt)
        .items(&items)
        .default(0)
        .interact_opt()?;

    Ok(selection.map(|i| accounts[i].id))
}

fn prompt_amount(prompt: &str) -> dialoguer::Result<u64> {
    let theme = ColorfulTheme::default();
    Input::<u64>::with_theme(&theme)
        .with_prompt(prompt)
        .validate_with(|value: &u64| -> Result<(), &'static str> {
            if *value > 0 {
                Ok(())
            } else {
                Err("Amount must be greater than zero")
            }
        })
        .interact_text()
}

fn prompt_owner() -> dialoguer::Result<String> {
    let theme = ColorfulTheme::default();
    let owner = Input::<String>::with_theme(&theme)
        .with_prompt("Owner full name")
        .validate_with(|value: &String| -> Result<(), &'static str> {
            if value.trim().is_empty() {
                Err("Owner name cannot be empty")
            } else {
                Ok(())
            }
        })
        .interact_text()?;
    Ok(owner.trim().to_string())
}

fn prompt_initial_deposit() -> dialoguer::Result<u64> {
    let theme = ColorfulTheme::default();
    Input::<u64>::with_theme(&theme)
        .with_prompt("Initial deposit ($)")
        .default(0)
        .interact_text()
}

fn pause(term: &Term) {
    println!("\n  {}", style("Press any key to continue…").dim());
    let _ = term.read_key();
}

// ───────────────────────── Actions ─────────────────────────

fn handle_create(bank: &mut Bank) -> dialoguer::Result<()> {
    print_section_header("CREATE NEW ACCOUNT");
    let owner = prompt_owner()?;
    let balance = prompt_initial_deposit()?;
    let id = bank.create_account(owner.clone(), balance);
    print_success(&format!(
        "Account #{id} opened for {owner} with {}.",
        format_money(balance)
    ));
    Ok(())
}

fn handle_deposit(bank: &mut Bank) -> dialoguer::Result<()> {
    print_section_header("DEPOSIT FUNDS");
    let Some(id) = pick_account(bank, "Select account")? else {
        return Ok(());
    };
    let amount = prompt_amount("Deposit amount ($)")?;
    match bank.deposit(id, amount) {
        Ok(new_balance) => print_success(&format!(
            "Deposited {} to #{id}. New balance: {}",
            format_money(amount),
            format_money(new_balance)
        )),
        Err(err) => print_error(&err.to_string()),
    }
    Ok(())
}

fn handle_withdraw(bank: &mut Bank) -> dialoguer::Result<()> {
    print_section_header("WITHDRAW FUNDS");
    let Some(id) = pick_account(bank, "Select account")? else {
        return Ok(());
    };
    let amount = prompt_amount("Withdraw amount ($)")?;
    match bank.withdraw(id, amount) {
        Ok(new_balance) => print_success(&format!(
            "Withdrew {} from #{id}. New balance: {}",
            format_money(amount),
            format_money(new_balance)
        )),
        Err(err) => print_error(&err.to_string()),
    }
    Ok(())
}

fn handle_transfer(bank: &mut Bank) -> dialoguer::Result<()> {
    print_section_header("INTERNAL TRANSFER");
    let Some(from_id) = pick_account(bank, "Sender account")? else {
        return Ok(());
    };
    let Some(to_id) = pick_account(bank, "Receiver account")? else {
        return Ok(());
    };
    let amount = prompt_amount("Transfer amount ($)")?;
    match bank.transfer(from_id, to_id, amount) {
        Ok(()) => print_success(&format!(
            "Transferred {} from #{from_id} to #{to_id}.",
            format_money(amount)
        )),
        Err(err) => print_error(&err.to_string()),
    }
    Ok(())
}

fn handle_history(bank: &Bank) -> dialoguer::Result<()> {
    print_section_header("ACCOUNT STATEMENT");
    let Some(id) = pick_account(bank, "Select account")? else {
        return Ok(());
    };
    match bank.get_account(id) {
        Ok(account) => {
            println!();
            print_statement_header(account);
            if account.transfers.is_empty() {
                println!("  {}", style("No transactions recorded for this account.").dim());
            } else {
                println!("{}", records_table(&account.transfers, false));
            }
        }
        Err(err) => print_error(&err.to_string()),
    }
    Ok(())
}

fn handle_all_accounts(bank: &Bank) {
    let accounts = bank.all_accounts();
    print_section_header(&format!("ALL BANK ACCOUNTS ({})", accounts.len()));
    if accounts.is_empty() {
        println!("  {}", style("No accounts created yet.").dim());
    } else {
        print_accounts_table(&accounts, bank.total_liquidity());
    }
}

fn handle_all_operations(bank: &Bank) {
    let ops = bank.all_operations();
    print_section_header(&format!("GLOBAL OPERATIONS LEDGER ({})", ops.len()));
    if ops.is_empty() {
        println!("  {}", style("No operations recorded yet.").dim());
    } else {
        println!("{}", records_table(ops, true));
    }
}

// ───────────────────────── Entry point ─────────────────────────

fn run() -> dialoguer::Result<()> {
    let term = Term::stdout();
    let theme = ColorfulTheme::default();
    let labels: Vec<&str> = Action::ALL.iter().map(|a| a.label()).collect();

    let mut bank = Bank::new();
    bank.seed_mock_data();

    loop {
        term.clear_screen()?;
        print_banner(&bank);
        println!();

        let choice = Select::with_theme(&theme)
            .with_prompt("Operations (↑/↓ to move, Enter to select)")
            .items(&labels)
            .default(0)
            .interact()?;

        let action = Action::ALL[choice];

        match action {
            Action::Create => handle_create(&mut bank)?,
            Action::Deposit => handle_deposit(&mut bank)?,
            Action::Withdraw => handle_withdraw(&mut bank)?,
            Action::Transfer => handle_transfer(&mut bank)?,
            Action::History => handle_history(&mut bank)?,
            Action::AllAccounts => handle_all_accounts(&bank),
            Action::AllOperations => handle_all_operations(&bank),
            Action::Exit => {
                println!(
                    "\n  {}\n",
                    style("Session closed. Goodbye!").cyan().bold()
                );
                return Ok(());
            }
        }

        pause(&term);
    }
}

fn main() {
    if let Err(err) = run() {
        eprintln!("\n  {} {err}", style("✖ Terminal error:").red().bold());
        std::process::exit(1);
    }
}